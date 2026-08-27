import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { parseVerificationJsonData } from '../src/services/verificationJsonParser.ts';
import { initializeReview } from '../src/services/matchingService.ts';
import type { BillingRow } from '../src/types/billing.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const COUNT = 6526;

function makeBillingRows(n: number): BillingRow[] {
  return Array.from({ length: n }, (_, i) => ({
    rowId: `row-${i + 2}`,
    sourceRowNumber: i + 2,
    cells: { patientName: `Patient ${i + 2}`, client: 'CORP' },
    reviewed: false,
    ignored: false,
    notes: [],
    correctionStatus: undefined,
    decision: undefined,
    duplicateStatus: undefined,
  }));
}

const raw = JSON.parse(readFileSync(join(__dirname, 'verification_real_format_6526.json'), 'utf-8'));
const parsed = parseVerificationJsonData(raw, COUNT);
if (!parsed.ok) throw new Error(parsed.error);

const billingRows = makeBillingRows(COUNT);
const init = initializeReview(billingRows, parsed.file.records, { patientName: 'patientName', client: 'client' });

const linked = Object.keys(init.verificationLinks).length;
const noEmail = init.workingRows.filter((r) => r.matchStatus === 'no_email').length;
const matchedHigh = init.workingRows.filter((r) => r.matchStatus === 'matched_high').length;

console.log('Review init:', { linked, totalBilling: COUNT, unmatched: init.unmatchedVerificationRecordIds.length });
console.log('Categories:', { matched_high: matchedHigh, no_email: noEmail });

for (const f of ['verification_results.json', 'verification_results_no_email.json', 'verification_apps_script_format.json']) {
  const data = JSON.parse(readFileSync(join(__dirname, f), 'utf-8'));
  const r = parseVerificationJsonData(data);
  console.log(`${f}: ${r.ok ? r.file.records.length + ' accepted' : r.error}`);
}

if (linked !== COUNT) {
  console.error(`Expected ${COUNT} linked, got ${linked}`);
  process.exit(1);
}
console.log('All checks passed.');
