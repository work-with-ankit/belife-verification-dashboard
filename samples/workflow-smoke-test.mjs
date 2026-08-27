/**
 * Headless workflow smoke test — run: node samples/workflow-smoke-test.mjs
 */
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import * as XLSX from 'xlsx';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

// Minimal inline validation (mirrors app logic)
function validateMapping(mapping) {
  const hasName = Boolean(mapping.customerName);
  const hasId = Boolean(
    mapping.uhid || mapping.caseId || mapping.proposalId || mapping.leadId ||
    mapping.billingId || mapping.mobile || mapping.referenceNumber
  );
  if (!hasName) return { ok: false, reason: 'missing name' };
  if (!hasId) return { ok: false, reason: 'missing identifier' };
  if (!mapping.email) return { ok: true, warn: 'email optional ok' };
  return { ok: true };
}

const billingPath = join(__dirname, 'sample_billing_no_email.xlsx');
const verifyPath = join(__dirname, 'verification_results_no_email.json');

const wb = XLSX.read(readFileSync(billingPath));
const sheet = wb.Sheets[wb.SheetNames[0]];
const rows = XLSX.utils.sheet_to_json(sheet);
const headers = Object.keys(rows[0] ?? {});

console.log('Billing rows:', rows.length);
console.log('Headers:', headers.join(', '));
console.log('Has Email column:', headers.some((h) => /email/i.test(h)));

const mapping = {
  customerName: 'Patient Name',
  uhid: 'UHID',
  caseId: 'Case ID',
  proposalId: 'Proposal ID',
  amount: 'Amount',
  date: 'Bill Date',
  mobile: 'Mobile',
  corporateClient: 'Corporate Client',
  company: 'Company',
  centre: 'Centre',
};

const mapCheck = validateMapping(mapping);
console.log('Mapping validation:', mapCheck);

const verification = JSON.parse(readFileSync(verifyPath, 'utf-8'));
console.log('Verification records:', verification.records.length);

// UHID-based match check
const uhids = new Set(rows.map((r) => r.UHID));
const matched = verification.records.filter((rec) => uhids.has(rec.uhid));
console.log('UHID matches:', matched.length, '/', verification.records.length);

const familyUhid = rows.filter((r) => r.UHID === 'UHID-FAM-001');
console.log('Same-UHID family rows (should NOT auto-duplicate):', familyUhid.length);

if (!mapCheck.ok) {
  console.error('FAIL: mapping blocked');
  process.exit(1);
}
if (rows.length === 0) {
  console.error('FAIL: no billing rows');
  process.exit(1);
}
if (matched.length < 4) {
  console.error('FAIL: expected at least 4 UHID matches');
  process.exit(1);
}

console.log('PASS: no-email billing workflow prerequisites satisfied');
