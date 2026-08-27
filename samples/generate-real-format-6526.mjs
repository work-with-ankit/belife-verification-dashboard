/**
 * Generate a 6526-record real-format verification JSON for parser testing.
 * Run: node samples/generate-real-format-6526.mjs
 */
import { writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const COUNT = 6526;

const statuses = ['matched_high', 'matched_probable', 'ambiguous', 'no_email'];
const risks = ['none', 'low', 'medium', 'high'];

const results = [];
for (let i = 0; i < COUNT; i++) {
  const row = i + 2;
  const status = statuses[i % statuses.length];
  const rec = {
    row,
    status,
    risk: risks[i % risks.length],
    excel_client: i % 20 === 0 ? 'SELF' : 'CORP',
  };
  if (status === 'no_email') {
    rec.mismatch_detail = 'SELF/self-pay; no booking email';
  } else if (status === 'ambiguous') {
    rec.mismatches = ['client', 'center'];
    rec.mismatch_detail = 'Multiple candidates';
  } else if (status === 'matched_probable') {
    rec.mismatches = ['proposal_id'];
    rec.match_by = 'patient_name';
    rec.confidence = '0.75';
  } else {
    rec.email_patient_name = `Patient ${row}`;
    rec.email_client = 'CORP';
    rec.sender = `patient${row}@example.com`;
    rec.match_by = 'proposal_id';
    rec.confidence = '0.98';
  }
  results.push(rec);
}

const payload = {
  meta: {
    period: 'Aug 2026',
    mailbox: 'billing@belife.in',
    generated: new Date().toISOString(),
    source_file: 'billing_aug_2026.csv',
    method: 'gmail_search',
  },
  results,
};

const outPath = join(__dirname, 'verification_real_format_6526.json');
writeFileSync(outPath, JSON.stringify(payload));
console.log(`Wrote ${COUNT} records to ${outPath}`);
