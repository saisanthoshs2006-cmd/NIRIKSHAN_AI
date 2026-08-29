# Joins the three lifecycle-stage extracts (from extractPdfs.py) by each
# work's stable reference code (e.g. MP620/2024-2025/133166) and derives the
# raw fields the app's importer (server/scripts/importPortalData.js) expects
# — physical/financial progress, an expected-completion-date benchmark, etc.
# — from real government fields, with no fabricated anomaly flags.
#
# Usage:
#   python3 transformPortalData.py <extracted-json-dir> <output-file.json>
#
# Expects recommended.json / sanctioned.json / completed.json (from
# extractPdfs.py) in <extracted-json-dir>. Writes a flat JSON array of raw
# work records to <output-file.json>, ready for:
#   node --env-file=.env server/scripts/importPortalData.js <output-file.json>

import json
import re
import statistics
import sys
from datetime import datetime, timedelta

REF_RE = re.compile(r"^WS/\s*(MP\d+/\d{4}-\d{4}/\d+)-?\s*(.*)$", re.DOTALL)

STATUS_PROGRESS = {
    "sanction": 5,
    "time estimation": 8,
    "vendor identification": 15,
    "physical inspection": 50,
    "work partially": 75,  # truncated variant of "Work partially Completed" seen in the export
    "work partially completed": 75,
    "work completed": 95,
}

# Median category-duration fallback when a category has too few completed
# samples to compute its own benchmark.
MIN_SAMPLES_FOR_CATEGORY_BENCHMARK = 5


def parse_date(value):
    if not value:
        return None
    # PDF cell-wrap artifacts leave stray spaces around the dashes (the cell
    # text was originally "23-\nOct-2024" and the newline became a space) —
    # normalize "23- Oct-2024" / "23 -Oct- 2024" back to "23-Oct-2024" before
    # parsing, otherwise every one of these silently fails to parse.
    value = re.sub(r"\s*-\s*", "-", value.strip())
    for fmt in ("%d-%b-%Y", "%d-%b-%y"):
        try:
            return datetime.strptime(value, fmt)
        except ValueError:
            continue
    return None


def parse_amount(value):
    if not value:
        return 0.0
    cleaned = re.sub(r"[^\d.]", "", value)
    try:
        return float(cleaned) if cleaned else 0.0
    except ValueError:
        return 0.0


def parse_ref(work_cell):
    # The text after the ref code (e.g. "Construction of roads, link roads...")
    # is a controlled work-TYPE label repeated across thousands of works, not
    # a per-work description — it's the category, used for cost-anomaly and
    # duplicate-detection grouping. The real per-work free-text description
    # lives in the separate "Work description" column.
    match = REF_RE.match(work_cell.strip())
    if not match:
        return None, None
    ref, category_label = match.groups()
    return ref.strip(), " ".join(category_label.split())


def parse_district(ida):
    if not ida:
        return ""
    match = re.match(r"^([^(]+)", ida)
    return match.group(1).strip() if match else ida.strip()


def sanitize_id(ref):
    return ref.replace("/", "-")


def load(data_dir, name):
    with open(f"{data_dir}/{name}") as f:
        return json.load(f)


def index_by_ref(payload, work_key):
    out = {}
    skipped = 0
    for row in payload["rows"]:
        work_cell = row.get(work_key, "")
        ref, category_label = parse_ref(work_cell)
        if not ref:
            skipped += 1
            continue
        out[ref] = {**row, "_ref": ref, "_category": category_label}
    return out, skipped


def main():
    if len(sys.argv) != 3:
        print("Usage: python3 transformPortalData.py <extracted-json-dir> <output-file.json>")
        sys.exit(1)

    data_dir, out_path = sys.argv[1], sys.argv[2]

    recommended_raw = load(data_dir, "recommended.json")
    sanctioned_raw = load(data_dir, "sanctioned.json")
    completed_raw = load(data_dir, "completed.json")

    recommended, rec_skipped = index_by_ref(recommended_raw, "WORK")
    sanctioned, san_skipped = index_by_ref(sanctioned_raw, "Work")
    completed, comp_skipped = index_by_ref(completed_raw, "Work")

    print(f"Recommended: {len(recommended)} parsed, {rec_skipped} skipped")
    print(f"Sanctioned:  {len(sanctioned)} parsed, {san_skipped} skipped")
    print(f"Completed:   {len(completed)} parsed, {comp_skipped} skipped")

    # Category-duration benchmark: for works present in BOTH sanctioned and
    # completed, how long (in days) did they typically take? Grouped by
    # category (the work-type label, e.g. "Construction of roads..."), since
    # real MPLADS data has no "expected completion date" field to draw on.
    durations_by_category = {}
    all_durations = []
    for ref, s in sanctioned.items():
        c = completed.get(ref)
        if not c:
            continue
        sanction_date = parse_date(s.get("Sanction Date", ""))
        completion_date = parse_date(c.get("Completion Date", ""))
        if not sanction_date or not completion_date:
            continue
        days = (completion_date - sanction_date).days
        if days < 0 or days > 3650:
            continue
        category = s.get("_category") or "Uncategorised"
        durations_by_category.setdefault(category, []).append(days)
        all_durations.append(days)

    global_median_duration = statistics.median(all_durations) if all_durations else 180
    category_benchmark = {}
    for category, days_list in durations_by_category.items():
        if len(days_list) >= MIN_SAMPLES_FOR_CATEGORY_BENCHMARK:
            category_benchmark[category] = statistics.median(days_list)
    print(f"Category duration benchmarks computed for {len(category_benchmark)} categories "
          f"(global median fallback: {global_median_duration:.0f} days)")

    all_refs = set(recommended) | set(sanctioned) | set(completed)
    print(f"Total unique works across all stages: {len(all_refs)}")

    records = []
    stage_counts = {"completed": 0, "sanctioned": 0, "recommended_only": 0}

    for ref in all_refs:
        rec = recommended.get(ref)
        san = sanctioned.get(ref)
        comp = completed.get(ref)

        description = (
            (san and san.get("Work description"))
            or (rec and rec.get("Work description"))
            or (comp and comp.get("Work Description"))
            or ""
        )
        category = (san and san.get("_category")) or (rec and rec.get("_category")) or (comp and comp.get("_category")) or "Uncategorised"
        ida = (san and san.get("IDA")) or (rec and rec.get("IDA")) or (comp and comp.get("IDA")) or ""
        state = (san and san.get("State")) or (rec and rec.get("State")) or (comp and comp.get("State")) or ""
        constituency = (
            (san and san.get("Constituency")) or (rec and rec.get("Constituency")) or (comp and comp.get("Constituency")) or ""
        )
        mp = (
            (san and san.get("Hon'ble Members of Parliament"))
            or (rec and rec.get("Hon'ble Members of Parliament"))
            or (comp and comp.get("Hon'ble Members of Parliament"))
            or ""
        )

        recommendation_date = rec and rec.get("Recommended date")
        recommended_amount = parse_amount(rec.get("RECOMMENDED AMOUNT ( ₹ )")) if rec else 0

        sanction_date = san and san.get("Sanction Date")
        sanction_amount = parse_amount(san.get("Sanction Amount ( ₹ )")) if san else 0
        work_status = (san and san.get("Work Status") or "").strip()

        completion_date = comp and comp.get("Completion Date")
        amount_disbursed = parse_amount(comp.get("Amount Disbursed ( ₹ )")) if comp else 0

        sanctioned_amount = sanction_amount or recommended_amount

        if comp:
            stage_counts["completed"] += 1
            current_status = "Completed"
            physical_progress = 100
            financial_progress = min(150, round((amount_disbursed / sanctioned_amount) * 100)) if sanctioned_amount else 0
        elif san:
            stage_counts["sanctioned"] += 1
            current_status = work_status or "Sanctioned"
            physical_progress = STATUS_PROGRESS.get(work_status.lower(), 30)
            # No partial-disbursement data is published for in-progress works,
            # so financial progress is assumed to track physical progress —
            # the financial-vs-physical mismatch signal only activates once a
            # work is Completed and we have a real disbursed-amount figure.
            financial_progress = physical_progress
        else:
            stage_counts["recommended_only"] += 1
            current_status = "Recommended (pending sanction)"
            physical_progress = 0
            financial_progress = 0

        effective_sanction_date = sanction_date or recommendation_date
        expected_completion_date = None
        if effective_sanction_date:
            sanction_dt = parse_date(effective_sanction_date)
            if sanction_dt:
                benchmark_days = category_benchmark.get(category, global_median_duration)
                expected_completion_date = (sanction_dt + timedelta(days=benchmark_days)).strftime("%Y-%m-%d")

        def iso(date_str):
            dt = parse_date(date_str)
            return dt.strftime("%Y-%m-%d") if dt else None

        record = {
            "id": sanitize_id(ref),
            "workName": (description[:90] + "…") if len(description) > 90 else description,
            "description": description or "No description available.",
            "district": parse_district(ida),
            "state": state,
            "category": category,
            "constituency": constituency,
            "mp": mp,
            "implementingAgency": ida,
            "vendor": ida,
            "sanctionedAmount": sanctioned_amount,
            "expenditure": amount_disbursed,
            "physicalProgress": physical_progress,
            "financialProgress": financial_progress,
            "recommendationDate": iso(recommendation_date) or iso(sanction_date) or iso(completion_date),
            "sanctionDate": iso(sanction_date),
            "expectedCompletionDate": expected_completion_date,
            "currentStatus": current_status,
            "_actualCompletionDate": iso(completion_date),
        }

        if not record["sanctionedAmount"] or not record["recommendationDate"]:
            continue

        records.append(record)

    print(f"Stage breakdown: {stage_counts}")
    print(f"Final records with usable data: {len(records)}")

    with open(out_path, "w") as f:
        json.dump(records, f, indent=2)
    print(f"Wrote {out_path}")


if __name__ == "__main__":
    main()
