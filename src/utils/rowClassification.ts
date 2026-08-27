/**
 * Canonical dashboard row classification.
 *
 * Summary cards, filters, and export preflight MUST use these rules — do not duplicate elsewhere.
 *
 * Rules:
 * - Total Excel Records: all loaded billing rows
 * - Fully Matched: verification genuinely matched (matched / matched_high) with no mismatch fields
 * - Mismatches: status mismatch OR verification mismatch fields/differences (not fully matched)
 * - High-Risk: normalized risk === 'high'
 * - Review Required: ambiguous, matched_probable, manual_review, meaningful mismatches, pending corrections;
 *   excludes reviewed, ignored, and SELF/self-pay rows
 * - No Email Found: verification no_email, excluding SELF/self-pay
 * - SELF / Ignored: union of SELF/self-pay OR explicitly ignored (no double count)
 * - Corrected Records: accepted_gmail, manual_edit, or approved correction
 * - Pending Approval: correctionStatus === 'pending'
 */

import type { BillingRow, ColumnMapping } from '../types/billing';
import type { VerificationRecord } from '../types/verification';
import { getCorrectionLabel, getMismatchLabel, getRowEmail, getRowFieldValue } from './matching';

export type MatchCategory =
  | 'matched'
  | 'matched_high'
  | 'matched_probable'
  | 'mismatch'
  | 'ambiguous'
  | 'manual_review'
  | 'no_email'
  | 'missing_in_gmail'
  | 'unlinked';

export interface RowClassification {
  matchCategory: MatchCategory;
  fullyMatched: boolean;
  mismatch: boolean;
  highRisk: boolean;
  reviewRequired: boolean;
  noEmail: boolean;
  selfPay: boolean;
  ignored: boolean;
  corrected: boolean;
  pendingApproval: boolean;
}

export interface DashboardStats {
  totalRows: number;
  fullyMatched: number;
  mismatches: number;
  highRisk: number;
  reviewRequired: number;
  noEmailFound: number;
  selfCount: number;
  ignoredCount: number;
  selfIgnored: number;
  correctedRecords: number;
  pendingApproval: number;
  gmailVerified: number;
  missingEntries: number;
  duplicates: number;
  accepted: number;
  kept: number;
  manuallyEdited: number;
  notesAdded: number;
  auditCount: number;
  highRiskUnresolved: number;
  manualReviewUnresolved: number;
}

/** Recognize SELF / SELF PAY / SELF-PAY / SELF PAYMENT (case-insensitive). */
export function isSelfPayValue(value: string | number | null | undefined): boolean {
  if (value === null || value === undefined) return false;
  const n = String(value).trim().toUpperCase().replace(/[\s_-]+/g, ' ');
  return n === 'SELF' || n === 'SELF PAY' || n === 'SELF PAYMENT';
}

export function collectSelfPayCandidateValues(
  row: BillingRow,
  mapping: ColumnMapping,
  verification?: VerificationRecord
): string[] {
  const values: string[] = [];
  const corp = getRowFieldValue(row, mapping, 'corporateClient');
  if (corp) values.push(corp);
  const billingClient = verification?.billingValues?.client;
  if (billingClient !== null && billingClient !== undefined) values.push(String(billingClient));
  const gmailClient = verification?.gmailValues?.client;
  if (gmailClient !== null && gmailClient !== undefined) values.push(String(gmailClient));
  const rawExcel = verification?.rawFields?.excel_client;
  if (rawExcel !== null && rawExcel !== undefined) values.push(String(rawExcel));
  return values;
}

export function isSelfPayRow(
  row: BillingRow,
  mapping: ColumnMapping,
  verification?: VerificationRecord
): boolean {
  return collectSelfPayCandidateValues(row, mapping, verification).some(isSelfPayValue);
}

function resolveMatchCategory(row: BillingRow, verification?: VerificationRecord): MatchCategory {
  const ms = row.matchStatus ?? 'unlinked';
  const orig = (verification?.originalStatus ?? '').toLowerCase().replace(/\s+/g, '_');
  if (ms === 'matched_high' || orig === 'matched_high') return 'matched_high';
  if (ms === 'matched_probable' || orig === 'matched_probable') return 'matched_probable';
  if (ms === 'ambiguous' || orig === 'ambiguous') return 'ambiguous';
  if (ms === 'no_email' || orig === 'no_email') return 'no_email';
  if (ms === 'missing_in_gmail') return 'missing_in_gmail';
  if (ms === 'mismatch' || verification?.status === 'mismatch') return 'mismatch';
  if (ms === 'manual_review') return 'manual_review';
  if (ms === 'matched') return 'matched';
  return 'unlinked';
}

export function classifyRow(
  row: BillingRow,
  mapping: ColumnMapping,
  verification?: VerificationRecord
): RowClassification {
  const matchCategory = resolveMatchCategory(row, verification);
  const selfPay = isSelfPayRow(row, mapping, verification);
  const ignored = row.ignored === true;

  const hasMismatchFields = (verification?.mismatchFields?.length ?? 0) > 0;
  const hasDifferences = (verification?.differences?.length ?? 0) > 0;

  const fullyMatched =
    !ignored &&
    (matchCategory === 'matched' ||
      matchCategory === 'matched_high' ||
      (verification?.status === 'matched' && !hasMismatchFields && !hasDifferences)) &&
    !hasMismatchFields &&
    !hasDifferences;

  const mismatch =
    !fullyMatched &&
    (matchCategory === 'mismatch' ||
      verification?.status === 'mismatch' ||
      hasMismatchFields ||
      (hasDifferences && matchCategory !== 'matched_high'));

  const highRisk = row.riskLevel === 'high';

  const isNoEmail = matchCategory === 'no_email';
  const noEmail = isNoEmail && !selfPay;

  const reviewRequired =
    !row.reviewed &&
    !ignored &&
    !selfPay &&
    (row.correctionStatus === 'pending' ||
      matchCategory === 'ambiguous' ||
      matchCategory === 'matched_probable' ||
      matchCategory === 'manual_review' ||
      mismatch ||
      (isNoEmail && !selfPay));

  const corrected =
    row.decision === 'accepted_gmail' ||
    row.decision === 'manual_edit' ||
    row.correctionStatus === 'approved';

  const pendingApproval = row.correctionStatus === 'pending';

  return {
    matchCategory,
    fullyMatched,
    mismatch,
    highRisk,
    reviewRequired,
    noEmail,
    selfPay,
    ignored,
    corrected,
    pendingApproval,
  };
}

export function aggregateDashboardStats(
  rows: BillingRow[],
  mapping: ColumnMapping,
  getVerification: (rowId: string) => VerificationRecord | undefined,
  extras: {
    unmatchedVerificationCount: number;
    missingInBillingCount: number;
    duplicateCount: number;
    auditCount: number;
  }
): DashboardStats {
  let fullyMatched = 0;
  let mismatches = 0;
  let highRisk = 0;
  let reviewRequired = 0;
  let noEmailFound = 0;
  let selfCount = 0;
  let ignoredCount = 0;
  let selfIgnoredSet = new Set<string>();
  let correctedRecords = 0;
  let pendingApproval = 0;
  let gmailVerified = 0;
  let accepted = 0;
  let kept = 0;
  let manuallyEdited = 0;
  let notesAdded = 0;
  let highRiskUnresolved = 0;
  let manualReviewUnresolved = 0;

  for (const row of rows) {
    const verification = getVerification(row.rowId);
    if (verification) gmailVerified++;
    const c = classifyRow(row, mapping, verification);

    if (c.fullyMatched) fullyMatched++;
    if (c.mismatch) mismatches++;
    if (c.highRisk) highRisk++;
    if (c.reviewRequired) reviewRequired++;
    if (c.noEmail) noEmailFound++;
    if (c.selfPay) {
      selfCount++;
      selfIgnoredSet.add(row.rowId);
    }
    if (c.ignored) {
      ignoredCount++;
      selfIgnoredSet.add(row.rowId);
    }
    if (c.corrected) correctedRecords++;
    if (c.pendingApproval) pendingApproval++;
    if (row.decision === 'accepted_gmail') accepted++;
    if (row.decision === 'kept_excel') kept++;
    if (row.decision === 'manual_edit') manuallyEdited++;
    if (row.notes.length > 0) notesAdded++;

    if (!row.reviewed && !row.ignored && c.highRisk) highRiskUnresolved++;
    if (
      !row.reviewed &&
      !row.ignored &&
      (c.matchCategory === 'ambiguous' ||
        c.matchCategory === 'matched_probable' ||
        c.matchCategory === 'manual_review')
    ) {
      manualReviewUnresolved++;
    }
  }

  return {
    totalRows: rows.length,
    fullyMatched,
    mismatches,
    highRisk,
    reviewRequired,
    noEmailFound,
    selfCount,
    ignoredCount,
    selfIgnored: selfIgnoredSet.size,
    correctedRecords,
    pendingApproval,
    gmailVerified,
    missingEntries: extras.unmatchedVerificationCount + extras.missingInBillingCount,
    duplicates: extras.duplicateCount,
    accepted,
    kept,
    manuallyEdited,
    notesAdded,
    auditCount: extras.auditCount,
    highRiskUnresolved,
    manualReviewUnresolved,
  };
}

export type DashboardFilters = {
  search: string;
  matchStatus: string;
  risk: string;
  mismatchType: string;
  corporateClient: string;
  company: string;
  centre: string;
  billDate: string;
  correctionStatus: string;
};

export const EMPTY_DASHBOARD_FILTERS: DashboardFilters = {
  search: '',
  matchStatus: '',
  risk: '',
  mismatchType: '',
  corporateClient: '',
  company: '',
  centre: '',
  billDate: '',
  correctionStatus: '',
};

function matchesMatchStatusFilter(c: RowClassification, filter: string): boolean {
  switch (filter) {
    case 'matched':
      return c.fullyMatched || c.matchCategory === 'matched' || c.matchCategory === 'matched_high';
    case 'mismatch':
      return c.mismatch;
    case 'manual_review':
      return (
        c.matchCategory === 'manual_review' ||
        c.matchCategory === 'ambiguous' ||
        c.matchCategory === 'matched_probable'
      );
    case 'no_email':
      return c.noEmail;
    case 'missing_in_gmail':
      return c.matchCategory === 'missing_in_gmail';
    case 'self_ignored':
      return c.selfPay || c.ignored;
    case 'high_risk':
      return c.highRisk;
    default:
      return true;
  }
}

export function rowPassesDashboardFilters(
  row: BillingRow,
  mapping: ColumnMapping,
  verification: VerificationRecord | undefined,
  filters: DashboardFilters
): boolean {
  const c = classifyRow(row, mapping, verification);

  const patient = getRowFieldValue(row, mapping, 'customerName');
  const uhid =
    getRowFieldValue(row, mapping, 'uhid') ||
    getRowFieldValue(row, mapping, 'caseId') ||
    getRowFieldValue(row, mapping, 'proposalId');
  const mobile = getRowFieldValue(row, mapping, 'mobile');
  const email = getRowEmail(row, mapping, verification);

  if (filters.search) {
    const q = filters.search.toLowerCase();
    const hay = `${patient} ${uhid} ${mobile} ${email} ${row.rowId} ${row.sourceRowNumber}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }

  if (filters.matchStatus && !matchesMatchStatusFilter(c, filters.matchStatus)) return false;
  if (filters.risk && row.riskLevel !== filters.risk) return false;

  if (filters.mismatchType) {
    const mt = getMismatchLabel(verification);
    if (!mt.toLowerCase().includes(filters.mismatchType.toLowerCase())) return false;
  }

  if (filters.corporateClient) {
    if (getRowFieldValue(row, mapping, 'corporateClient') !== filters.corporateClient) return false;
  }
  if (filters.company) {
    if (getRowFieldValue(row, mapping, 'company') !== filters.company) return false;
  }
  if (filters.centre) {
    if (getRowFieldValue(row, mapping, 'centre') !== filters.centre) return false;
  }
  if (filters.billDate) {
    const v = getRowFieldValue(row, mapping, 'date') || getRowFieldValue(row, mapping, 'testDate');
    if (!v.includes(filters.billDate)) return false;
  }
  if (filters.correctionStatus) {
    const label = getCorrectionLabel(row);
    if (label.toLowerCase() !== filters.correctionStatus.toLowerCase()) return false;
  }

  return true;
}
