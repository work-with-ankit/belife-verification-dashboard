import type { BillingRow, ColumnMapping, RiskLevel, StandardField } from '../types/billing';
import { FIELD_ALIASES } from '../types/billing';
import type { VerificationRecord } from '../types/verification';
import {
  normalizeAmount,
  normalizeDate,
  normalizeEmail,
  normalizeId,
  normalizeMobile,
  normalizeName,
  normalizeText,
} from './normalize';

export function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function suggestFieldMapping(headers: string[]): Partial<Record<StandardField, string>> {
  const mapping: Partial<Record<StandardField, string>> = {};
  const usedHeaders = new Set<string>();

  for (const [field, aliases] of Object.entries(FIELD_ALIASES) as [StandardField, string[]][]) {
    for (const header of headers) {
      if (usedHeaders.has(header)) continue;
      const normalized = normalizeHeader(header);
      const exact = aliases.some((alias) => normalized === alias);
      const contains = aliases.some((alias) => normalized.includes(alias) && alias.length >= 4);
      if (exact || contains) {
        mapping[field] = header;
        usedHeaders.add(header);
        break;
      }
    }
  }

  return mapping;
}

export function getRowFieldValue(
  row: { cells: Record<string, string | number | null> },
  mapping: Partial<Record<StandardField, string>>,
  field: StandardField
): string {
  const col = mapping[field];
  if (!col) return '';
  const val = row.cells[col];
  if (val === null || val === undefined) return '';
  return String(val);
}

export function generateRowId(
  row: { sourceRowNumber: number; cells: Record<string, string | number | null> },
  mapping: Partial<Record<StandardField, string>>
): string {
  const idPriority: StandardField[] = [
    'billingId', 'uhid', 'proposalId', 'caseId', 'leadId', 'referenceNumber',
  ];
  for (const field of idPriority) {
    const val = getRowFieldValue(row, mapping, field);
    if (val) return val;
  }
  return `ROW-${row.sourceRowNumber}`;
}

export interface BillingRowFingerprint {
  rowId: string;
  billingRowId: string;
  uhid: string;
  caseId: string;
  proposalId: string;
  leadId: string;
  mobile: string;
  email: string;
  referenceNumber: string;
  patientName: string;
  billDate: string;
  testDate: string;
  amount: string;
  company: string;
  centre: string;
  corporateClient: string;
}

export function buildBillingFingerprint(
  row: BillingRow,
  mapping: ColumnMapping
): BillingRowFingerprint {
  return {
    rowId: row.rowId,
    billingRowId: normalizeId(getRowFieldValue(row, mapping, 'billingId') || row.rowId),
    uhid: normalizeId(getRowFieldValue(row, mapping, 'uhid')),
    caseId: normalizeId(getRowFieldValue(row, mapping, 'caseId')),
    proposalId: normalizeId(getRowFieldValue(row, mapping, 'proposalId')),
    leadId: normalizeId(getRowFieldValue(row, mapping, 'leadId')),
    mobile: normalizeMobile(getRowFieldValue(row, mapping, 'mobile')),
    email: normalizeEmail(getRowFieldValue(row, mapping, 'email')),
    referenceNumber: normalizeId(getRowFieldValue(row, mapping, 'referenceNumber')),
    patientName: normalizeName(getRowFieldValue(row, mapping, 'customerName')),
    billDate: normalizeDate(getRowFieldValue(row, mapping, 'date')),
    testDate: normalizeDate(getRowFieldValue(row, mapping, 'testDate')),
    amount: normalizeAmount(getRowFieldValue(row, mapping, 'amount')),
    company: normalizeText(getRowFieldValue(row, mapping, 'company')),
    centre: normalizeText(getRowFieldValue(row, mapping, 'centre')),
    corporateClient: normalizeText(getRowFieldValue(row, mapping, 'corporateClient')),
  };
}

export interface VerificationFingerprint {
  recordId: string;
  billingRowId: string;
  uhid: string;
  caseId: string;
  proposalId: string;
  leadId: string;
  mobile: string;
  email: string;
  referenceNumber: string;
  patientName: string;
  billDate: string;
  amount: string;
}

export function buildVerificationFingerprint(record: VerificationRecord): VerificationFingerprint {
  const gv = record.gmailValues;
  return {
    recordId: record.recordId,
    billingRowId: normalizeId(record.billingRowId ?? ''),
    uhid: normalizeId(record.uhid ?? gv.uhid),
    caseId: normalizeId(record.caseId ?? gv.caseId),
    proposalId: normalizeId(record.proposalId ?? gv.proposalId),
    leadId: normalizeId(record.leadId ?? gv.leadId),
    mobile: normalizeMobile(record.mobile ?? gv.mobile),
    email: normalizeEmail(record.email ?? gv.email),
    referenceNumber: normalizeId(record.referenceNumber ?? gv.referenceNumber),
    patientName: normalizeName(record.patientName ?? gv.patientName ?? gv.customerName),
    billDate: normalizeDate(gv.date ?? gv.billDate ?? gv.testDate),
    amount: normalizeAmount(gv.amount),
  };
}

export interface MatchCandidate {
  rowId: string;
  method: string;
  priority: number;
}

export function findMatchCandidates(
  record: VerificationRecord,
  rows: BillingRow[],
  mapping: ColumnMapping
): MatchCandidate[] {
  const vf = buildVerificationFingerprint(record);
  const candidates: MatchCandidate[] = [];

  for (const row of rows) {
    const bf = buildBillingFingerprint(row, mapping);

    if (vf.billingRowId && bf.billingRowId && vf.billingRowId === bf.billingRowId) {
      candidates.push({ rowId: row.rowId, method: 'billingRowId', priority: 1 });
      continue;
    }
    if (vf.uhid && bf.uhid && vf.uhid === bf.uhid) {
      candidates.push({ rowId: row.rowId, method: 'uhid', priority: 2 });
      continue;
    }
    if (vf.caseId && bf.caseId && vf.caseId === bf.caseId) {
      candidates.push({ rowId: row.rowId, method: 'caseId', priority: 3 });
      continue;
    }
    if (vf.proposalId && bf.proposalId && vf.proposalId === bf.proposalId) {
      candidates.push({ rowId: row.rowId, method: 'proposalId', priority: 4 });
      continue;
    }
    if (vf.leadId && bf.leadId && vf.leadId === bf.leadId) {
      candidates.push({ rowId: row.rowId, method: 'leadId', priority: 5 });
      continue;
    }
    if (vf.referenceNumber && bf.referenceNumber && vf.referenceNumber === bf.referenceNumber) {
      candidates.push({ rowId: row.rowId, method: 'referenceNumber', priority: 6 });
      continue;
    }
    if (vf.mobile && bf.mobile && vf.mobile.length >= 10 && vf.mobile === bf.mobile) {
      candidates.push({ rowId: row.rowId, method: 'mobile', priority: 7 });
      continue;
    }
    if (vf.email && bf.email && vf.email === bf.email) {
      candidates.push({ rowId: row.rowId, method: 'email', priority: 8 });
      continue;
    }

    // Conservative fallback: patient name + date + (company or centre)
    if (vf.patientName && bf.patientName && vf.patientName === bf.patientName) {
      const dateMatch = vf.billDate && bf.billDate && vf.billDate === bf.billDate;
      const orgMatch =
        (vf.patientName && bf.corporateClient && normalizeText(record.gmailValues.corporateClient as string) === bf.corporateClient) ||
        (bf.company && normalizeText(record.gmailValues.company as string) === bf.company) ||
        (bf.centre && normalizeText(record.gmailValues.centre as string) === bf.centre);
      if (dateMatch && orgMatch) {
        candidates.push({ rowId: row.rowId, method: 'name+date+org', priority: 9 });
      } else if (dateMatch && vf.amount && bf.amount && vf.amount === bf.amount) {
        candidates.push({ rowId: row.rowId, method: 'name+date+amount', priority: 10 });
      }
    }
  }

  return candidates.sort((a, b) => a.priority - b.priority);
}

export function computeRiskLevel(status: string, confidence: number): RiskLevel {
  if (status === 'matched') return confidence >= 0.9 ? 'low' : 'medium';
  if (status === 'mismatch') return confidence < 0.8 ? 'high' : 'medium';
  if (status === 'manual_review') return 'high';
  if (status === 'duplicate') return 'medium';
  return 'none';
}

const DUPLICATE_REASON_LABELS: Record<string, string> = {
  billingId: 'Same Billing ID',
  proposalId: 'Same Proposal ID',
  caseId: 'Same Case ID',
  leadId: 'Same Lead ID',
  referenceNumber: 'Same Reference',
  email: 'Same Email',
  mobile: 'Same Mobile',
};

/** Duplicate groups — UHID alone is NOT used (family records rule) */
export function findDuplicateGroups(
  rows: BillingRow[],
  mapping: ColumnMapping
): Map<string, { label: string; rowIds: string[]; key: string; reason: string }> {
  const groups = new Map<string, string[]>();
  const duplicateKeys: StandardField[] = [
    'billingId', 'proposalId', 'caseId', 'leadId', 'referenceNumber', 'email', 'mobile',
  ];

  for (const row of rows) {
    if (row.ignored) continue;
    for (const key of duplicateKeys) {
      const val = getRowFieldValue(row, mapping, key);
      if (!val.trim()) continue;
      let normVal = val.toLowerCase().trim();
      if (key === 'mobile') normVal = normalizeMobile(val);
      if (key === 'email') normVal = normalizeEmail(val);
      const groupKey = `${key}:${normVal}`;
      const existing = groups.get(groupKey) ?? [];
      existing.push(row.rowId);
      groups.set(groupKey, existing);
    }
  }

  const duplicates = new Map<string, { label: string; rowIds: string[]; key: string; reason: string }>();
  for (const [key, ids] of groups) {
    if (ids.length > 1) {
      const [field, ...rest] = key.split(':');
      const reason = DUPLICATE_REASON_LABELS[field] ?? `Same ${field}`;
      duplicates.set(key, {
        key,
        reason,
        label: `${reason}: ${rest.join(':')}`,
        rowIds: ids,
      });
    }
  }
  return duplicates;
}

export function collectUniqueFieldValues(
  rows: BillingRow[],
  mapping: ColumnMapping,
  field: StandardField
): string[] {
  const set = new Set<string>();
  for (const row of rows) {
    const v = getRowFieldValue(row, mapping, field);
    if (v.trim()) set.add(v);
  }
  return [...set].sort();
}

export function getRowEmail(row: BillingRow, mapping: ColumnMapping, verification?: VerificationRecord): string {
  const excelEmail = getRowFieldValue(row, mapping, 'email');
  if (excelEmail) return excelEmail;
  if (row.verificationEmail) return row.verificationEmail;
  if (verification?.email) return verification.email;
  const gvEmail = verification?.gmailValues?.email;
  if (gvEmail !== null && gvEmail !== undefined) return String(gvEmail);
  return '';
}

export function getUhidOrCaseId(row: BillingRow, mapping: ColumnMapping): string {
  return (
    getRowFieldValue(row, mapping, 'uhid') ||
    getRowFieldValue(row, mapping, 'caseId') ||
    getRowFieldValue(row, mapping, 'proposalId') ||
    getRowFieldValue(row, mapping, 'leadId') ||
    row.rowId
  );
}

export function getMismatchLabel(record?: VerificationRecord): string {
  if (!record) return '—';
  if (record.mismatchDetail) return record.mismatchDetail;
  if (record.mismatchFields && record.mismatchFields.length > 0) {
    return record.mismatchFields.join(', ');
  }
  if (record.differences.length > 0) {
    return record.differences.map((d) => d.field).join(', ');
  }
  if (record.mismatchField) return record.mismatchField;
  if (record.status === 'mismatch') return 'value';
  return '—';
}

export function getCorrectionLabel(row: BillingRow): string {
  if (row.ignored) return 'Ignored';
  if (row.correctionStatus === 'approved') return 'Approved';
  if (row.correctionStatus === 'pending') return 'Pending';
  if (row.decision === 'accepted_gmail') return 'Pending (Gmail)';
  if (row.decision === 'manual_edit') return 'Pending (Edit)';
  if (row.decision === 'kept_excel') return 'Kept Excel';
  return 'None';
}

export type { DashboardFilters } from './rowClassification';
export { EMPTY_DASHBOARD_FILTERS, rowPassesDashboardFilters } from './rowClassification';
