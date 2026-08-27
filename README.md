# BeLife — Gmail Verification & Rectification Dashboard

Browser-based internal tool for billing Excel ↔ Gmail verification review, safe corrections, audit trail, and clean billing export.

## Setup

```bash
npm install
npm run dev
```

Open the URL shown in the terminal (typically `http://localhost:5173`).

## Build

```bash
npm run build
npm run preview
```

## Workflow

1. **Upload & Mapping** — Upload billing Excel/CSV, map columns to standard fields, upload Gmail verification JSON.
2. **Dashboard** — Review mismatches, accept Gmail values, keep Excel values, edit manually, add notes.
3. **Duplicates** — Review duplicate groups; mark, keep, or select master record.
4. **Missing Entries** — Handle records missing in billing or Gmail.
5. **Master Mapping** — Define reusable correction rules and apply to pending rows.
6. **Audit Log** — Full audit trail with filters and export.
7. **Export** — Clean billing file, audit workbook, review summary, save/load session.

## Excel Format

Upload `.xlsx`, `.xls`, or `.csv` with column headers. The app auto-suggests mappings for common header names (email, customer name, amount, etc.). Required mapped fields:

- Patient / Customer Name
- At least one identifier: UHID, Case ID, Proposal ID, Lead ID, Billing ID, Mobile, or Reference Number

**Email is optional** in Excel — it can come from verification JSON only.

## Verification JSON Format

Upload `verification_results.json` from an external Gmail verification session:

```json
{
  "metadata": {
    "billingMonth": "December 2026",
    "gmailAccount": "u/0",
    "generatedAt": "2026-12-10T10:30:00Z"
  },
  "records": [
    {
      "billingRowId": "BL-001",
      "email": "customer@example.com",
      "status": "matched",
      "confidence": 0.98,
      "gmailValues": {},
      "billingValues": {},
      "differences": []
    }
  ]
}
```

Supported statuses: `matched`, `mismatch`, `missing_in_billing`, `missing_in_gmail`, `duplicate`, `manual_review`.

Download a template from Upload & Mapping → **JSON format/template download**.

## Save / Load Session

- **Save Session** — Downloads a `.json` file with complete review state (schema version 1).
- **Load Session** — Restore from a saved session file on the Export page.

**Important:** Data lives in browser memory only. Save your session before closing the page.

## Export Outputs

| File | Description |
|------|-------------|
| `Billing_Clean_{Month}.xlsx` | Corrected billing with original column order |
| `Billing_Audit_{Month}.xlsx` | Detailed audit trail |
| `Review_Summary_{Month}.json` | Summary statistics |
| `BeLife_Session_{Month}.json` | Full session for later restore |

## Sample Data

Fake sample files in `samples/`:

- `sample_billing_no_email.xlsx` — Billing Excel **without Email column** (primary test file)
- `verification_results_no_email.json` — Verification JSON matched by UHID
- `sample_billing.xlsx` / `verification_results.json` — Legacy samples with email column

### Quick test (no Email in Excel)

1. Enter reviewer name (e.g. `ankit`) in the header.
2. Upload `samples/sample_billing_no_email.xlsx`
3. Confirm mapping (Patient Name + UHID auto-map; Email warning is OK)
4. Upload `samples/verification_results_no_email.json`
5. Click **Review शुरू करें** → Dashboard shows 6 billing rows
6. Review UHID-1003 mismatch, approve/ignore/export as needed
7. Save Session → refresh → Load Session on Export tab

Run headless smoke test: `node samples/workflow-smoke-test.mjs`

## Known Limitations

- No Gmail OAuth or live Gmail integration (verification JSON is uploaded externally).
- No localStorage persistence — session memory only unless explicitly saved.
- Bulk Gmail accept requires confidence ≥ 90%.
- Manual billing row creation requires at least an email in verification data.
- `billingRowId` in verification JSON must match billing row IDs after mapping confirmation.

## Security / Privacy

- All processing is client-side; no data is sent to external servers.
- No analytics, no console logging of full customer records.
- Gmail data is read-only; no write/delete/send operations.

## Tech Stack

- React 19 + TypeScript + Vite
- React Router
- SheetJS (`xlsx`) for Excel import/export
- Context + useReducer for state
