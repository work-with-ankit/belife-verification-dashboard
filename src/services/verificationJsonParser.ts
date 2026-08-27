import type { VerificationFile, VerificationRecord, VerificationStatus } from '../types/verification';
import { generateId } from '../utils/format';

const VALID_STATUSES: VerificationStatus[] = [
  'matched',
  'mismatch',
  'missing_in_billing',
  'missing_in_gmail',
  'duplicate',
  'manual_review',
];

const STATUS_ALIASES: Record<string, VerificationStatus> = {
  matched: 'matched',
  matched_high: 'matched',
  matched_probable: 'manual_review',
  match: 'matched',
  exact_match: 'matched',
  fully_matched: 'matched',
  full_match: 'matched',
  ok: 'matched',
  mismatch: 'mismatch',
  mismatched: 'mismatch',
  conflict: 'mismatch',
  diff: 'mismatch',
  ambiguous: 'manual_review',
  no_email: 'manual_review',
  missing_in_billing: 'missing_in_billing',
  missinginbilling: 'missing_in_billing',
  'missing in billing': 'missing_in_billing',
  gmail_only: 'missing_in_billing',
  not_in_excel: 'missing_in_billing',
  missing_in_gmail: 'missing_in_gmail',
  missingingmail: 'missing_in_gmail',
  'missing in gmail': 'missing_in_gmail',
  excel_only: 'missing_in_gmail',
  not_in_gmail: 'missing_in_gmail',
  duplicate: 'duplicate',
  dup: 'duplicate',
  manual_review: 'manual_review',
  manual: 'manual_review',
  review: 'manual_review',
  review_required: 'manual_review',
  high_risk: 'manual_review',
  pending: 'manual_review',
};

const RECORD_ARRAY_KEYS = [
  'records',
  'results',
  'verificationResults',
  'verification_results',
  'data',
  'entries',
  'rows',
  'items',
  'verificationData',
  'gmailVerificationResults',
];

const REAL_GMAIL_FIELD_MAP: [string, string][] = [
  ['email_patient_name', 'patientName'],
  ['email_client', 'client'],
  ['email_company', 'company'],
  ['email_center', 'centre'],
  ['email_visit_type', 'visit'],
  ['email_test_date', 'testDate'],
  ['email_proposal_id', 'proposalId'],
  ['email_package', 'package'],
  ['email_category', 'category'],
  ['sender', 'sender'],
  ['subject', 'subject'],
  ['email_date', 'emailDate'],
  ['thread_id', 'threadId'],
  ['email_excerpt', 'emailExcerpt'],
  ['notes', 'notes'],
];

const REAL_EXCEL_FIELD_MAP: [string, string][] = [
  ['excel_client', 'client'],
];

function normalizeStatus(raw: unknown): { status: VerificationStatus; originalStatus: string } {
  const original = typeof raw === 'string' ? raw.trim() : '';
  if (!original) return { status: 'manual_review', originalStatus: '' };
  const key = original.toLowerCase().replace(/\s+/g, '_');
  const status = STATUS_ALIASES[key] ?? (VALID_STATUSES.includes(key as VerificationStatus) ? (key as VerificationStatus) : 'manual_review');
  return { status, originalStatus: original };
}

function asRecord(val: unknown): Record<string, unknown> | null {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return val as Record<string, unknown>;
  }
  return null;
}

function pickValue(obj: Record<string, unknown>, keys: string[]): string | number | null | undefined {
  for (const key of keys) {
    const val = obj[key];
    if (val === null || val === undefined || val === '') continue;
    if (typeof val === 'string' || typeof val === 'number') return val;
  }
  return undefined;
}

function pickString(obj: Record<string, unknown>, keys: string[]): string | undefined {
  const val = pickValue(obj, keys);
  if (val === undefined || val === null) return undefined;
  return String(val).trim() || undefined;
}

function parseCsvRowNumber(raw: Record<string, unknown>): number | undefined {
  const val = pickValue(raw, ['row', 'rowNumber', 'row_number', 'csvRow', 'csv_row']);
  if (val === undefined || val === null) return undefined;
  const num = typeof val === 'number' ? val : parseInt(String(val), 10);
  if (!Number.isFinite(num) || num < 2) return undefined;
  return num;
}

function parseConfidence(raw: Record<string, unknown>, status: VerificationStatus): number {
  if (typeof raw.confidence === 'number') return raw.confidence;
  if (typeof raw.confidence === 'string') {
    const n = parseFloat(raw.confidence);
    if (!Number.isNaN(n)) return n > 1 ? n / 100 : n;
  }
  if (typeof raw.matchConfidence === 'number') return raw.matchConfidence;
  if (status === 'matched') return 0.95;
  return 0;
}

function buildGmailValues(raw: Record<string, unknown>): Record<string, string | number | null> {
  const existing = asRecord(raw.gmailValues) ?? asRecord(raw.gmail_values) ?? asRecord(raw.gmail);
  const out: Record<string, string | number | null> = {};

  if (existing) {
    for (const [k, v] of Object.entries(existing)) {
      if (v === null || v === undefined) out[k] = null;
      else if (typeof v === 'string' || typeof v === 'number') out[k] = v;
      else out[k] = String(v);
    }
  }

  for (const [srcKey, destKey] of REAL_GMAIL_FIELD_MAP) {
    const val = raw[srcKey];
    if (val !== null && val !== undefined && val !== '') {
      if (typeof val === 'string' || typeof val === 'number') out[destKey] = val;
    }
  }

  for (const [k, v] of Object.entries(raw)) {
    if (v === null || v === undefined) continue;
    if (/^email_/i.test(k) && !REAL_GMAIL_FIELD_MAP.some(([sk]) => sk === k)) {
      const field = k.replace(/^email_/i, '');
      if (typeof v === 'string' || typeof v === 'number') out[field] = v;
    }
  }

  const directFields = [
    'email', 'amount', 'patientName', 'patient', 'uhid', 'caseId', 'proposalId',
    'mobile', 'date', 'testDate', 'tpa', 'insurer', 'centre', 'center', 'visit',
    'company', 'corporateClient', 'referenceNumber',
  ];
  for (const field of directFields) {
    const val = pickValue(raw, [field, field.toLowerCase()]);
    if (val !== undefined && out[field] === undefined) {
      out[field] = val as string | number;
    }
  }
  return out;
}

function buildBillingValues(raw: Record<string, unknown>): Record<string, string | number | null> {
  const existing = asRecord(raw.billingValues) ?? asRecord(raw.billing_values) ?? asRecord(raw.excel);
  const out: Record<string, string | number | null> = {};

  if (existing) {
    for (const [k, v] of Object.entries(existing)) {
      if (v === null || v === undefined) out[k] = null;
      else if (typeof v === 'string' || typeof v === 'number') out[k] = v;
      else out[k] = String(v);
    }
  }

  for (const [srcKey, destKey] of REAL_EXCEL_FIELD_MAP) {
    const val = raw[srcKey];
    if (val !== null && val !== undefined && val !== '') {
      if (typeof val === 'string' || typeof val === 'number') out[destKey] = val;
    }
  }

  for (const [k, v] of Object.entries(raw)) {
    if (v === null || v === undefined) continue;
    if (/^excel_/i.test(k)) {
      const field = k.replace(/^excel_/i, '');
      const normalizedKey = field.charAt(0).toLowerCase() + field.slice(1);
      if (typeof v === 'string' || typeof v === 'number') out[normalizedKey] = v;
    }
  }
  return out;
}

function buildMismatchFields(raw: Record<string, unknown>): string[] {
  if (Array.isArray(raw.mismatches)) {
    return raw.mismatches.map((m) => String(m)).filter(Boolean);
  }
  return [];
}

function buildDifferences(
  raw: Record<string, unknown>,
  mismatchFields: string[]
): VerificationRecord['differences'] {
  if (Array.isArray(raw.differences)) {
    return raw.differences.map((d) => {
      const diff = asRecord(d) ?? {};
      return {
        field: String(diff.field ?? diff.name ?? ''),
        billingValue: (diff.billingValue ?? diff.excelValue ?? diff.oldValue ?? null) as string | number | null,
        gmailValue: (diff.gmailValue ?? diff.newValue ?? null) as string | number | null,
      };
    });
  }

  if (mismatchFields.length > 0) {
    const gmailValues = buildGmailValues(raw);
    const billingValues = buildBillingValues(raw);
    return mismatchFields.map((field) => ({
      field,
      billingValue: billingValues[field] ?? billingValues[field.replace(/_/g, '')] ?? null,
      gmailValue: gmailValues[field] ?? gmailValues[field.replace(/_/g, '')] ?? null,
    }));
  }

  const gmailValues = buildGmailValues(raw);
  const billingValues = buildBillingValues(raw);
  const diffs: VerificationRecord['differences'] = [];
  const keys = new Set([...Object.keys(gmailValues), ...Object.keys(billingValues)]);
  for (const field of keys) {
    const g = gmailValues[field];
    const b = billingValues[field];
    if (g !== undefined && b !== undefined && String(g) !== String(b)) {
      diffs.push({ field, billingValue: b ?? null, gmailValue: g ?? null });
    }
  }
  return diffs;
}

function parseRecord(raw: Record<string, unknown>, index: number): { record?: VerificationRecord; warning?: string; error?: string } {
  const csvRowNumber = parseCsvRowNumber(raw);
  const gmailValues = buildGmailValues(raw);
  const billingValues = buildBillingValues(raw);

  const billingRowId = pickString(raw, [
    'billingRowId', 'billing_row_id', 'rowId', 'row_id', 'id', 'excelRowId', 'excel_row_id',
  ]);
  const uhid = pickString(raw, ['uhid', 'UHID', 'uhId']);
  const caseId = pickString(raw, ['caseId', 'case_id', 'caseID', 'Case ID']);
  const proposalId = pickString(raw, ['proposalId', 'proposal_id', 'proposalID', 'Proposal ID', 'proposalNo'])
    ?? pickString(raw, ['email_proposal_id']);
  const leadId = pickString(raw, ['leadId', 'lead_id', 'Lead ID']);
  const mobile = pickString(raw, ['mobile', 'phone', 'mobileNo', 'Mobile']);
  const patientName = pickString(raw, [
    'patientName', 'patient_name', 'patient', 'Patient', 'Patient Name', 'customerName', 'name', 'email_patient_name',
  ]) ?? pickString(gmailValues as Record<string, unknown>, ['patientName', 'patient']);
  const email = pickString(raw, ['email', 'Email', 'mail', 'gmailEmail', 'gmail_email', 'sender'])
    ?? pickString(gmailValues as Record<string, unknown>, ['email', 'sender']);
  const referenceNumber = pickString(raw, ['referenceNumber', 'reference', 'ref', 'proposalRef']);

  // Real format: csv row number alone is sufficient
  const hasIdentifier =
    csvRowNumber !== undefined ||
    billingRowId ||
    uhid ||
    caseId ||
    proposalId ||
    leadId ||
    mobile ||
    referenceNumber ||
    email ||
    patientName ||
    raw.status !== undefined;

  if (!hasIdentifier) {
    return { error: `Row ${index + 1}: no row number or identifier — skipped.` };
  }

  const rawStatus = raw.status ?? raw.matchStatus ?? raw.match_status ?? raw.verificationStatus ?? raw.result;
  const { status, originalStatus } = normalizeStatus(rawStatus);
  const confidence = parseConfidence(raw, status);
  const mismatchFields = buildMismatchFields(raw);
  const differences = buildDifferences(raw, mismatchFields);
  const mismatchDetail = pickString(raw, ['mismatch_detail', 'mismatchDetail']);
  const matchBy = pickString(raw, ['match_by', 'matchBy']);
  const risk = pickString(raw, ['risk']);

  const recordId =
    csvRowNumber !== undefined
      ? `row-${csvRowNumber}`
      : pickString(raw, ['recordId', 'record_id']) ??
        billingRowId ??
        uhid ??
        proposalId ??
        caseId ??
        `rec-${index}-${generateId()}`;

  return {
    record: {
      recordId,
      csvRowNumber,
      billingRowId: billingRowId ?? (csvRowNumber !== undefined ? `ROW-${csvRowNumber}` : undefined),
      uhid,
      caseId,
      proposalId,
      leadId,
      mobile,
      patientName,
      email,
      referenceNumber,
      status,
      originalStatus,
      risk,
      mismatchFields: mismatchFields.length > 0 ? mismatchFields : undefined,
      mismatchDetail,
      matchBy,
      confidence,
      gmailValues,
      billingValues,
      differences,
      mismatchField:
        pickString(raw, ['mismatchField', 'mismatch_field']) ??
        mismatchFields[0] ??
        differences[0]?.field,
      rawFields: { ...raw },
    },
  };
}

function extractMetadata(obj: Record<string, unknown>): VerificationFile['metadata'] {
  const meta = asRecord(obj.metadata) ?? asRecord(obj.meta) ?? {};
  return {
    billingMonth: pickString(meta, ['period', 'billingMonth', 'billing_month']),
    gmailAccount: pickString(meta, ['mailbox', 'gmailAccount', 'gmail_account']),
    generatedAt: pickString(meta, ['generated', 'generatedAt', 'generated_at']),
    sourceFile: pickString(meta, ['source_file', 'sourceFile']),
    method: pickString(meta, ['method']),
    note: pickString(meta, ['note']),
  };
}

function extractRecordArray(data: unknown): { records: unknown[]; metadata: VerificationFile['metadata'] } {
  if (Array.isArray(data)) {
    return { records: data, metadata: {} };
  }

  const obj = asRecord(data);
  if (!obj) {
    return { records: [], metadata: {} };
  }

  const metadata = extractMetadata(obj);

  for (const key of RECORD_ARRAY_KEYS) {
    if (Array.isArray(obj[key])) {
      return { records: obj[key] as unknown[], metadata };
    }
  }

  for (const wrapper of ['payload', 'output', 'response', 'body', 'verification']) {
    const nested = asRecord(obj[wrapper]);
    if (!nested) continue;
    for (const key of RECORD_ARRAY_KEYS) {
      if (Array.isArray(nested[key])) {
        return { records: nested[key] as unknown[], metadata: { ...metadata, ...extractMetadata(nested) } };
      }
    }
    if (Array.isArray(nested)) {
      return { records: nested, metadata };
    }
  }

  return { records: [], metadata };
}

export function parseVerificationJsonData(
  data: unknown,
  billingRowCount?: number
): { ok: true; file: VerificationFile; warnings: string[] } | { ok: false; error: string } {
  const { records: rawRecords, metadata } = extractRecordArray(data);

  if (rawRecords.length === 0) {
    return {
      ok: false,
      error:
        'Could not find verification records in JSON. Expected a "records" or "results" array.',
    };
  }

  const records: VerificationRecord[] = [];
  const warnings: string[] = [];
  let skipped = 0;

  for (let i = 0; i < rawRecords.length; i++) {
    const item = rawRecords[i];
    const raw = asRecord(item);
    if (!raw) {
      skipped++;
      if (skipped <= 5) warnings.push(`Item ${i + 1}: not an object — skipped.`);
      continue;
    }
    const parsed = parseRecord(raw, i);
    if (parsed.error) {
      skipped++;
      if (skipped <= 5) warnings.push(parsed.error);
      continue;
    }
    if (parsed.warning) warnings.push(parsed.warning);

    const rec = parsed.record!;
    if (rec.csvRowNumber !== undefined && billingRowCount !== undefined) {
      const idx = rec.csvRowNumber - 2;
      if (idx < 0 || idx >= billingRowCount) {
        skipped++;
        if (skipped <= 5) {
          warnings.push(`CSV row ${rec.csvRowNumber} out of range (billing has ${billingRowCount} data rows) — skipped.`);
        }
        continue;
      }
    }

    records.push(rec);
  }

  if (records.length === 0) {
    return {
      ok: false,
      error: `No usable verification records found (${rawRecords.length} rows read, ${skipped} skipped). Check JSON format.`,
    };
  }

  if (skipped > 0) {
    warnings.unshift(`${skipped} row(s) skipped during import (${records.length} accepted).`);
  }

  return {
    ok: true,
    file: { metadata, records },
    warnings,
  };
}
