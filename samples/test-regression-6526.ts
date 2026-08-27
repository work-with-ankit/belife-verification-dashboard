/**
 * Regression test for 6526-row real format + classification layer.
 * Run: npx tsx samples/test-regression-6526.ts
 */
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { parseVerificationJsonData } from '../src/services/verificationJsonParser.ts';
import { initializeReview } from '../src/services/matchingService.ts';
import {
  aggregateDashboardStats,
  classifyRow,
  isSelfPayValue,
  rowPassesDashboardFilters,
  EMPTY_DASHBOARD_FILTERS,
} from '../src/utils/rowClassification.ts';
import type { BillingRow } from '../src/types/billing.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const COUNT = 6526;

function makeBillingRows(n: number): BillingRow[] {
  return Array.from({ length: n }, (_, i) => ({
    rowId: `row-${i + 2}`,
    sourceRowNumber: i + 2,
    cells: {
      patientName: `Patient ${i + 2}`,
      corporateClient: i % 20 === 0 ? 'SELF' : 'CORP',
    },
    originalCells: {
      patientName: `Patient ${i + 2}`,
      corporateClient: i % 20 === 0 ? 'SELF' : 'CORP',
    },
    reviewed: false,
    ignored: false,
    notes: [],
    decision: 'pending' as const,
    correctionStatus: 'none' as const,
    riskLevel: 'none' as const,
  }));
}

const raw = JSON.parse(readFileSync(join(__dirname, 'verification_real_format_6526.json'), 'utf-8'));
const parsed = parseVerificationJsonData(raw, COUNT);
if (!parsed.ok) throw new Error(parsed.error);

const billingRows = makeBillingRows(COUNT);
const mapping = { patientName: 'patientName', corporateClient: 'corporateClient' };
const init = initializeReview(billingRows, parsed.file.records, mapping);

const links: Record<string, string> = {};
for (const [rowId, recId] of Object.entries(init.verificationLinks)) links[rowId] = recId;
const recordsById = new Map(init.records.map((r) => [r.recordId, r]));

const stats = aggregateDashboardStats(
  init.workingRows,
  mapping,
  (rowId) => {
    const recId = init.verificationLinks[rowId];
    return recId ? recordsById.get(recId) : undefined;
  },
  { unmatchedVerificationCount: 0, missingInBillingCount: 0, duplicateCount: 0, auditCount: 0 }
);

const filteredDefault = init.workingRows.filter((row) => {
  const recId = init.verificationLinks[row.rowId];
  const v = recId ? recordsById.get(recId) : undefined;
  return rowPassesDashboardFilters(row, mapping, v, EMPTY_DASHBOARD_FILTERS);
});

console.log('=== Regression 6526 ===');
console.log('Parsed:', parsed.file.records.length);
console.log('Linked:', Object.keys(init.verificationLinks).length);
console.log('Default filter visible:', filteredDefault.length);
console.log('Stats:', {
  total: stats.totalRows,
  fullyMatched: stats.fullyMatched,
  mismatches: stats.mismatches,
  selfCount: stats.selfCount,
  selfIgnored: stats.selfIgnored,
  noEmail: stats.noEmailFound,
});

if (parsed.file.records.length !== COUNT) throw new Error('Parse count mismatch');
if (Object.keys(init.verificationLinks).length !== COUNT) throw new Error('Link count mismatch');
if (filteredDefault.length !== COUNT) throw new Error(`Default filters hide rows: ${filteredDefault.length}`);
if (stats.selfCount === 0) throw new Error('SELF count should not be zero');
if (!isSelfPayValue('SELF-PAY')) throw new Error('SELF-PAY detection failed');

const mismatchFiltered = init.workingRows.filter((row) => {
  const recId = init.verificationLinks[row.rowId];
  const v = recId ? recordsById.get(recId) : undefined;
  return rowPassesDashboardFilters(row, mapping, v, { ...EMPTY_DASHBOARD_FILTERS, matchStatus: 'mismatch' });
});
console.log('Mismatch filter rows:', mismatchFiltered.length);

console.log('ALL REGRESSION CHECKS PASSED');
