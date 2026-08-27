import type { BillingRow, ColumnMapping, RiskLevel } from '../types/billing';
import type { VerificationRecord } from '../types/verification';
import {
  buildBillingFingerprint,
  computeRiskLevel,
  findMatchCandidates,
  getMismatchLabel,
  getRowEmail,
} from '../utils/matching';

export interface ReviewInitResult {
  verificationLinks: Record<string, string>;
  recordLinks: Record<string, string>;
  unmatchedVerificationRecordIds: string[];
  workingRows: BillingRow[];
  records: VerificationRecord[];
}

/** Link verification record to billing row by CSV row number (header = row 1) */
function linkByCsvRowNumber(record: VerificationRecord, workingRows: BillingRow[]): BillingRow | undefined {
  if (record.csvRowNumber === undefined || record.csvRowNumber < 2) return undefined;
  const bySource = workingRows.find((r) => r.sourceRowNumber === record.csvRowNumber);
  if (bySource) return bySource;
  const idx = record.csvRowNumber - 2;
  if (idx >= 0 && idx < workingRows.length) return workingRows[idx];
  return undefined;
}

function resolveMatchStatus(record: VerificationRecord, hasEmail: boolean): string {
  const orig = (record.originalStatus ?? '').toLowerCase().replace(/\s+/g, '_');
  if (orig === 'no_email') return 'no_email';
  if (orig === 'matched_high' || orig === 'matched_probable') return orig;
  if (orig === 'ambiguous') return 'manual_review';
  if (!hasEmail && record.status === 'manual_review') return 'no_email';
  return record.status;
}

function resolveRiskLevel(record: VerificationRecord): RiskLevel {
  const r = (record.risk ?? '').toLowerCase();
  if (r === 'high') return 'high';
  if (r === 'medium') return 'medium';
  if (r === 'low') return 'low';
  if (r === 'none') return 'none';
  return computeRiskLevel(record.status, record.confidence);
}

export function initializeReview(
  workingRows: BillingRow[],
  records: VerificationRecord[],
  mapping: ColumnMapping
): ReviewInitResult {
  const verificationLinks: Record<string, string> = {};
  const recordLinks: Record<string, string> = {};
  const usedBillingRows = new Set<string>();
  const updatedRecords: VerificationRecord[] = [];

  for (const record of records) {
    if (record.status === 'missing_in_billing') {
      updatedRecords.push({ ...record, matchedBillingRowId: undefined, matchMethod: undefined });
      continue;
    }

    // Primary: link by CSV row number (real verification format)
    const csvLinked = linkByCsvRowNumber(record, workingRows);
    if (csvLinked && !usedBillingRows.has(csvLinked.rowId)) {
      usedBillingRows.add(csvLinked.rowId);
      verificationLinks[csvLinked.rowId] = record.recordId;
      recordLinks[record.recordId] = csvLinked.rowId;
      updatedRecords.push({
        ...record,
        matchedBillingRowId: csvLinked.rowId,
        matchMethod: record.matchBy ?? 'csv_row',
      });
      continue;
    }
    if (csvLinked && usedBillingRows.has(csvLinked.rowId)) {
      updatedRecords.push({
        ...record,
        status: 'manual_review',
        matchedBillingRowId: undefined,
        matchMethod: 'csv_row-duplicate-target',
      });
      continue;
    }

    const candidates = findMatchCandidates(record, workingRows, mapping);
    const uniqueRowIds = [...new Set(candidates.map((c) => c.rowId))];

    if (uniqueRowIds.length === 1) {
      const best = candidates[0];
      const rowId = best.rowId;
      if (!usedBillingRows.has(rowId)) {
        usedBillingRows.add(rowId);
        verificationLinks[rowId] = record.recordId;
        recordLinks[record.recordId] = rowId;
        updatedRecords.push({
          ...record,
          matchedBillingRowId: rowId,
          matchMethod: best.method,
        });
        continue;
      }
      updatedRecords.push({
        ...record,
        status: 'manual_review',
        matchedBillingRowId: undefined,
        matchMethod: 'ambiguous-duplicate-target',
      });
      continue;
    }

    if (uniqueRowIds.length === 0) {
      updatedRecords.push({
        ...record,
        status: record.status === 'missing_in_gmail' ? 'missing_in_gmail' : 'missing_in_gmail',
        matchedBillingRowId: undefined,
        matchMethod: 'no-match',
      });
      continue;
    }

    updatedRecords.push({
      ...record,
      status: 'manual_review',
      matchedBillingRowId: undefined,
      matchMethod: `ambiguous:${uniqueRowIds.length}-candidates`,
    });
  }

  const unmatchedVerificationRecordIds = updatedRecords
    .filter((r) => !recordLinks[r.recordId] && r.status !== 'missing_in_billing')
    .map((r) => r.recordId);

  const recordById = new Map(updatedRecords.map((r) => [r.recordId, r]));

  const updatedRows = workingRows.map((row) => {
    const recordId = verificationLinks[row.rowId];
    const record = recordId ? recordById.get(recordId) : undefined;

    const verificationEmail = record ? getRowEmail(row, mapping, record) : undefined;
    const excelEmail = buildBillingFingerprint(row, mapping).email;
    const hasEmail = Boolean(excelEmail || verificationEmail || record?.email || record?.gmailValues?.sender);

    const matchStatus = record ? resolveMatchStatus(record, hasEmail) : 'missing_in_gmail';
    const riskLevel = record ? resolveRiskLevel(record) : 'none';
    const mismatchType = getMismatchLabel(record);

    return {
      ...row,
      verificationEmail: verificationEmail || (record?.email ? String(record.email) : undefined),
      matchStatus,
      riskLevel,
      mismatchType: mismatchType !== '—' ? mismatchType : undefined,
    };
  });

  return {
    verificationLinks,
    recordLinks,
    unmatchedVerificationRecordIds,
    workingRows: updatedRows,
    records: updatedRecords,
  };
}

export function getVerificationForBillingRow(
  rowId: string,
  verificationLinks: Record<string, string>,
  records: VerificationRecord[]
): VerificationRecord | undefined {
  const recordId = verificationLinks[rowId];
  if (!recordId) return undefined;
  return records.find((r) => r.recordId === recordId);
}

export function getUnmatchedRecords(
  records: VerificationRecord[],
  unmatchedIds: string[]
): VerificationRecord[] {
  const idSet = new Set(unmatchedIds);
  return records.filter(
    (r) =>
      idSet.has(r.recordId) ||
      r.status === 'missing_in_billing' ||
      (!r.matchedBillingRowId && r.status !== 'matched')
  );
}
