# Extracts tabular data from the MPLADS portal's PDF exports (Works
# Recommended / Works Sanctioned / Works Completed) into intermediate JSON,
# ready for transformPortalData.py to join and derive risk signals from.
#
# Requires: pip install pdfplumber
#
# Usage:
#   python3 extractPdfs.py <input-dir> <output-dir>
#
# Expects these three files in <input-dir> (exact names, as downloaded from
# the MPLADS portal's export feature):
#   "Works Recommended.pdf"
#   "Works Sanctioned.pdf"
#   "Works Completed.pdf"
#
# Writes recommended.json / sanctioned.json / completed.json to <output-dir>.
#
# Note on file choice: the portal sometimes offers more than one export of
# the same underlying data at different pagination density (e.g. one row per
# page vs several rows per page) — same grand total, wildly different page
# counts. Prefer whichever copy has FEWER pages (denser tables); it's the
# same data and extracts far faster. Rename it to the exact filename above.

import pdfplumber
import json
import sys
import time

JOBS = [
    ("Works Recommended.pdf", "recommended.json"),
    ("Works Sanctioned.pdf", "sanctioned.json"),
    ("Works Completed.pdf", "completed.json"),
]


def clean_cell(v):
    if v is None:
        return ""
    return " ".join(str(v).split())


def extract_file(src_dir, out_dir, src_name, out_name):
    src_path = f"{src_dir}/{src_name}"
    out_path = f"{out_dir}/{out_name}"
    rows = []
    header = None
    t0 = time.time()

    with pdfplumber.open(src_path) as pdf:
        total_pages = len(pdf.pages)
        for i, page in enumerate(pdf.pages):
            tables = page.extract_tables()
            for table in tables:
                if not table:
                    continue
                for row in table:
                    cells = [clean_cell(c) for c in row]
                    if not cells or not cells[0]:
                        continue
                    if cells[0].lower().startswith("sr"):
                        if header is None:
                            header = cells
                        continue
                    if cells[0].lower().startswith("grand"):
                        continue
                    if header is None:
                        continue
                    record = dict(zip(header, cells))
                    rows.append(record)

            if (i + 1) % 200 == 0 or (i + 1) == total_pages:
                elapsed = time.time() - t0
                rate = (i + 1) / elapsed
                eta = (total_pages - (i + 1)) / rate if rate > 0 else 0
                print(f"[{src_name}] page {i+1}/{total_pages} | {len(rows)} rows | {elapsed:.0f}s elapsed | ETA {eta:.0f}s", flush=True)

    with open(out_path, "w") as f:
        json.dump({"header": header, "rows": rows}, f)

    print(f"[{src_name}] DONE: {len(rows)} rows -> {out_path}", flush=True)
    return len(rows)


def main():
    if len(sys.argv) != 3:
        print("Usage: python3 extractPdfs.py <input-dir> <output-dir>")
        sys.exit(1)

    src_dir, out_dir = sys.argv[1], sys.argv[2]
    total = 0
    for src_name, out_name in JOBS:
        total += extract_file(src_dir, out_dir, src_name, out_name)
    print(f"ALL DONE. Total rows: {total}", flush=True)


if __name__ == "__main__":
    main()
