import * as XLSX from 'xlsx';
import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(readFileSync(join(__dirname, 'sample_billing_no_email.json'), 'utf-8'));
const ws = XLSX.utils.json_to_sheet(data);
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, 'Billing');
const out = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
writeFileSync(join(__dirname, 'sample_billing_no_email.xlsx'), out);
console.log('Created samples/sample_billing_no_email.xlsx');
