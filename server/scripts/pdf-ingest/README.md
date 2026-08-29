# Real MPLADS portal data pipeline

Turns the MPLADS portal's PDF exports (Works Recommended / Sanctioned /
Completed) into the app's database. Three steps:

```bash
pip install pdfplumber

# 1. Extract tables from the PDFs into intermediate JSON
python3 server/scripts/pdf-ingest/extractPdfs.py <pdf-download-dir> <json-out-dir>

# 2. Join the three lifecycle stages by each work's reference code and
#    derive raw fields (progress estimates, expected-completion benchmark)
python3 server/scripts/pdf-ingest/transformPortalData.py <json-out-dir> server/data/rawWorks.portal.json

# 3. Import into SQLite — auto-derives cost anomaly, delay, duplicate, and
#    vendor/office-concentration signals
node --env-file=.env server/scripts/importPortalData.js server/data/rawWorks.portal.json
```

Step 1 takes several minutes (~0.3–0.9s/page depending on table density) —
it's the slow step, run once per refresh. Steps 2–3 take seconds.

## Known data-quality decisions (read before re-running with new exports)

- **Two exports of the same data**: the portal sometimes offers the same
  underlying data at very different page-density (e.g. 700 pages vs 9,000
  pages for an identical grand total). Use whichever has *fewer* pages —
  same data, extracts far faster.
- **Duplicate/overlap detection** requires each description to have at least
  6 meaningful words (`MIN_DESCRIPTION_TOKENS_FOR_DUPLICATE_CHECK` in
  `server/deriveSignals.js` and `server/riskEngine.js`). Real MPLADS
  descriptions are often terse boilerplate ("purchase of street lights")
  that legitimately recurs across dozens of unrelated works — without this
  filter, description-similarity alone flags the large majority of the
  dataset as "duplicates". The non-geo similarity threshold is also much
  higher (0.85) than the geo-based one (0.55) for the same reason.
- **Cost-anomaly threshold is per-category, not fixed**: real MPLADS
  category labels span wildly different project scales (a "Street lights"
  category includes both a single pole and a 274-location bulk contract), so
  a fixed "15% above median" threshold flags ~75% of everything. Each
  category's own 85th-percentile cost variance is used as its bar instead
  (see `categoryVarianceThreshold` in both engine files) — adapts
  automatically to whatever dataset is loaded.
- **No expected-completion-date field exists** in the real data — it's
  estimated per category from the historical sanction-to-completion duration
  of that category's already-completed works (median, falling back to the
  dataset-wide median for categories with fewer than 5 completed samples).
- **No partial-disbursement data** is published for in-progress works, so
  financial progress is assumed to track physical progress until a work is
  marked Completed (real disbursed-amount figure) — otherwise every
  in-progress work would falsely trigger the financial-vs-physical mismatch
  signal purely from missing data, not a real anomaly.
- **No vendor field** — MPLADS tracks the implementing government office
  (IDA), reused in the `vendor` column so the existing
  vendor-concentration logic works unchanged; UI labels say "Vendor/Office".
- **No coordinates** — duplicate detection falls back to constituency match
  instead of geo-distance.

If you re-run this against a fresh export and the flagged percentages look
implausible again (almost everything or almost nothing flagged), profile the
actual score/variance distribution before touching thresholds blindly — see
the commit history around this pipeline's introduction for the diagnostic
approach (sampling pairwise scores within category/constituency groups).
