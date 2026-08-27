import type { ColumnMapping } from '../types/billing';
import { IDENTIFIER_FIELDS, NAME_FIELDS } from '../types/billing';
import type { VerificationFile, VerificationRecord, VerificationStatus } from '../types/verification';
import type { SessionData } from '../types/session';
import { SESSION_SCHEMA_VERSION } from '../types/session';
import { generateId } from './format';

const VALID_STATUSES: VerificationStatus[] = [
  'matched',
  'mismatch',
  'missing_in_billing',
  'missing_in_gmail',
  'duplicate',
  'manual_review',
];

export interface MappingValidationResult {
  error: string | null;
  warnings: string[];
}

export function validateColumnMapping(mapping: ColumnMapping): MappingValidationResult {
  const warnings: string[] = [];

  const hasName = NAME_FIELDS.some((f) => Boolean(mapping[f]));
  if (!hasName) {
    return {
      error: 'Map at least one Patient / Customer Name column before continuing.',
      warnings,
    };
  }

  const hasIdentifier = IDENTIFIER_FIELDS.some((f) => Boolean(mapping[f]));
  if (!hasIdentifier) {
    return {
      error:
        'Map at least one identifier column (UHID, Case ID, Proposal ID, Lead ID, Billing ID, Mobile, or Reference Number).',
      warnings,
    };
  }

  if (!mapping.email) {
    warnings.push(
      'Email is not mapped in Excel — this is OK. Email will be taken from verification JSON where available.'
    );
  }
  if (!mapping.amount) {
    warnings.push('Amount is not mapped — mismatch review on amounts will be limited.');
  }
  if (!mapping.date && !mapping.testDate) {
    warnings.push('No date column mapped — date-based matching will be limited.');
  }

  return { error: null, warnings };
}

function pickString(obj: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim()) return val.trim();
    if (typeof val === 'number') return String(val);
  }
  const gv = obj.gmailValues;
  if (gv && typeof gv === 'object') {
    const g = gv as Record<string, unknown>;
    for (const key of keys) {
      const val = g[key];
      if (typeof val === 'string' && val.trim()) return val.trim();
      if (typeof val === 'number') return String(val);
    }
  }
  return undefined;
}

function parseVerificationRecord(raw: Record<string, unknown>, index: number): VerificationRecord | { error: string } {
  const rawStatus = raw.status as VerificationStatus;
  const status: VerificationStatus = VALID_STATUSES.includes(rawStatus) ? rawStatus : 'manual_review';
  const statusWarning =
    rawStatus && !VALID_STATUSES.includes(rawStatus)
      ? `Record at index ${index}: unknown status "${String(raw.status)}". Treated as manual_review.`
      : null;

  const billingRowId = pickString(raw, ['billingRowId', 'billing_row_id', 'id']);
  const uhid = pickString(raw, ['uhid', 'UHID']);
  const caseId = pickString(raw, ['caseId', 'case_id', 'caseID']);
  const proposalId = pickString(raw, ['proposalId', 'proposal_id', 'proposalID']);
  const leadId = pickString(raw, ['leadId', 'lead_id']);
  const mobile = pickString(raw, ['mobile', 'phone', 'mobileNo']);
  const patientName = pickString(raw, ['patientName', 'patient', 'customerName', 'name']);
  const email = pickString(raw, ['email', 'mail']);
  const referenceNumber = pickString(raw, ['referenceNumber', 'reference', 'ref']);

  const hasIdentifier =
    billingRowId || uhid || caseId || proposalId || leadId || mobile || referenceNumber || email || patientName;

  if (!hasIdentifier) {
    return { error: `Record at index ${index}: at least one identifier field is required.` };
  }

  const recordId =
    typeof raw.recordId === 'string' && raw.recordId
      ? raw.recordId
      : billingRowId || uhid || proposalId || caseId || `rec-${index}-${generateId()}`;

  const record: VerificationRecord = {
    recordId,
    billingRowId,
    uhid,
    caseId,
    proposalId,
    leadId,
    mobile,
    patientName,
    email,
    referenceNumber,
    status,
    confidence: typeof raw.confidence === 'number' ? raw.confidence : 0,
    gmailValues: (raw.gmailValues && typeof raw.gmailValues === 'object'
      ? raw.gmailValues
      : {}) as Record<string, string | number | null>,
    billingValues: (raw.billingValues && typeof raw.billingValues === 'object'
      ? raw.billingValues
      : {}) as Record<string, string | number | null>,
    differences: Array.isArray(raw.differences)
      ? raw.differences.map((d: unknown) => {
          const diff = d as Record<string, unknown>;
          return {
            field: String(diff.field ?? ''),
            billingValue: (diff.billingValue as string | number | null) ?? null,
            gmailValue: (diff.gmailValue as string | number | null) ?? null,
          };
        })
      : [],
    mismatchField: typeof raw.mismatchField === 'string' ? raw.mismatchField : undefined,
  };

  return statusWarning ? { ...record, _warning: statusWarning } as VerificationRecord & { _warning?: string } : record;
}

export function validateVerificationJson(
  data: unknown
): { ok: true; file: VerificationFile; warnings: string[] } | { ok: false; error: string } {
  if (!data || typeof data !== 'object') {
    return { ok: false, error: 'Invalid JSON: expected an object.' };
  }

  const obj = data as Record<string, unknown>;

  if (!Array.isArray(obj.records)) {
    return { ok: false, error: 'Invalid JSON: "records" must be an array.' };
  }

  const metadata = (obj.metadata && typeof obj.metadata === 'object'
    ? obj.metadata
    : {}) as VerificationFile['metadata'];

  const records: VerificationRecord[] = [];
  const warnings: string[] = [];

  for (let i = 0; i < obj.records.length; i++) {
    const rec = obj.records[i];
    if (!rec || typeof rec !== 'object') {
      return { ok: false, error: `Invalid record at index ${i}: expected an object.` };
    }
    const parsed = parseVerificationRecord(rec as Record<string, unknown>, i);
    if ('error' in parsed && !('recordId' in parsed)) {
      return { ok: false, error: (parsed as { error: string }).error };
    }
    const recWithWarn = parsed as VerificationRecord & { _warning?: string };
    if (recWithWarn._warning) warnings.push(recWithWarn._warning);
    const { _warning: _, ...cleanRec } = recWithWarn;
    records.push(cleanRec);
  }

  return { ok: true, file: { metadata, records }, warnings };
}

export function validateSessionData(
  data: unknown
): { ok: true; session: SessionData } | { ok: false; error: string } {
  if (!data || typeof data !== 'object') {
    return { ok: false, error: 'Invalid session file: expected JSON object.' };
  }

  const obj = data as Record<string, unknown>;
  const version = obj.schemaVersion;

  if (version !== SESSION_SCHEMA_VERSION && version !== 1) {
    return {
      ok: false,
      error: `Incompatible session schema version. Expected ${SESSION_SCHEMA_VERSION}, got ${String(version)}.`,
    };
  }

  if (!Array.isArray(obj.originalRows) || !Array.isArray(obj.workingRows)) {
    return { ok: false, error: 'Invalid session: missing row data.' };
  }

  if (!Array.isArray(obj.auditLog)) {
    return { ok: false, error: 'Invalid session: missing audit log.' };
  }

  const session = obj as unknown as SessionData;

  // Migrate v1 sessions
  if (version === 1) {
    session.schemaVersion = SESSION_SCHEMA_VERSION;
    session.verificationLinks = session.verificationLinks ?? {};
    session.unmatchedVerificationRecordIds = session.unmatchedVerificationRecordIds ?? [];
    session.workingRows = session.workingRows.map((row) => ({
      ...row,
      correctionStatus: row.correctionStatus ?? 'none',
      ignored: row.ignored ?? false,
      riskLevel: row.riskLevel ?? 'none',
    }));
  }

  return { ok: true, session };
}

export function requireReviewer(reviewer: string): string | null {
  if (!reviewer.trim()) {
    return 'Please enter a reviewer name in the header before performing actions.';
  }
  return null;
}

export function isReviewReady(state: {
  reviewStarted: boolean;
  billingFile: unknown;
  workingRows: unknown[];
  mappingConfirmed: boolean;
  verificationResults: unknown;
}): boolean {
  return Boolean(
    state.reviewStarted &&
      state.billingFile &&
      state.mappingConfirmed &&
      state.verificationResults &&
      state.workingRows.length > 0
  );
}
