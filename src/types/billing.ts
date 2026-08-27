export type CellValue = string | number | null;

export type CorrectionStatus = 'none' | 'pending' | 'approved' | 'ignored';

export type RiskLevel = 'low' | 'medium' | 'high' | 'none';

export interface BillingRow {
  sourceRowNumber: number;
  rowId: string;
  cells: Record<string, CellValue>;
  /** Immutable snapshot at import time — never mutated */
  originalCells: Record<string, CellValue>;
  createdDuringVerification?: boolean;
  notes: string[];
  decision: ReviewDecisionType;
  reviewed: boolean;
  duplicateStatus?: 'none' | 'marked_duplicate' | 'master' | 'kept';
  duplicateGroupId?: string;
  missingCategory?: 'missing_in_billing' | 'missing_in_gmail' | 'none';
  ignoredWithReason?: string;
  /** Correction approval workflow */
  correctionStatus: CorrectionStatus;
  ignored: boolean;
  /** Populated after review initialization from verification JSON */
  verificationEmail?: string;
  matchStatus?: string;
  riskLevel: RiskLevel;
  mismatchType?: string;
}

export type ReviewDecisionType =
  | 'pending'
  | 'accepted_gmail'
  | 'kept_excel'
  | 'manual_edit'
  | 'note_only';

export interface BillingFileState {
  fileName: string;
  headers: string[];
  sheetName: string;
}

export type StandardField =
  | 'billingId'
  | 'uhid'
  | 'caseId'
  | 'proposalId'
  | 'leadId'
  | 'customerName'
  | 'email'
  | 'mobile'
  | 'amount'
  | 'date'
  | 'testDate'
  | 'corporateClient'
  | 'tpa'
  | 'insurer'
  | 'company'
  | 'centre'
  | 'visit'
  | 'product'
  | 'referenceNumber'
  | 'invoiceNumber'
  | 'status';

export type ColumnMapping = Partial<Record<StandardField, string>>;

export const NAME_FIELDS: StandardField[] = ['customerName'];

export const IDENTIFIER_FIELDS: StandardField[] = [
  'uhid',
  'caseId',
  'proposalId',
  'leadId',
  'billingId',
  'mobile',
  'referenceNumber',
];

export const STANDARD_FIELDS: { key: StandardField; label: string; group?: string }[] = [
  { key: 'customerName', label: 'Patient / Customer Name', group: 'Patient' },
  { key: 'uhid', label: 'UHID', group: 'Identifier' },
  { key: 'caseId', label: 'Case ID', group: 'Identifier' },
  { key: 'proposalId', label: 'Proposal ID', group: 'Identifier' },
  { key: 'leadId', label: 'Lead ID', group: 'Identifier' },
  { key: 'billingId', label: 'Billing ID', group: 'Identifier' },
  { key: 'mobile', label: 'Mobile', group: 'Identifier' },
  { key: 'referenceNumber', label: 'Reference / Proposal Number', group: 'Identifier' },
  { key: 'email', label: 'Email (optional in Excel)', group: 'Contact' },
  { key: 'mobile', label: 'Mobile', group: 'Contact' },
  { key: 'amount', label: 'Amount', group: 'Billing' },
  { key: 'date', label: 'Bill Date', group: 'Billing' },
  { key: 'testDate', label: 'Test Date', group: 'Billing' },
  { key: 'corporateClient', label: 'Corporate Client', group: 'Org' },
  { key: 'company', label: 'Company', group: 'Org' },
  { key: 'centre', label: 'Centre', group: 'Org' },
  { key: 'tpa', label: 'TPA', group: 'Org' },
  { key: 'insurer', label: 'Insurer', group: 'Org' },
  { key: 'visit', label: 'Visit', group: 'Billing' },
  { key: 'product', label: 'Product / Policy', group: 'Other' },
  { key: 'invoiceNumber', label: 'Invoice Number', group: 'Other' },
  { key: 'status', label: 'Status', group: 'Other' },
];

/** Deduplicated standard fields for mapping UI */
export const MAPPING_FIELDS: { key: StandardField; label: string; group: string }[] = [
  { key: 'customerName', label: 'Patient / Customer Name', group: 'Patient' },
  { key: 'uhid', label: 'UHID', group: 'Identifier' },
  { key: 'caseId', label: 'Case ID', group: 'Identifier' },
  { key: 'proposalId', label: 'Proposal ID', group: 'Identifier' },
  { key: 'leadId', label: 'Lead ID', group: 'Identifier' },
  { key: 'billingId', label: 'Billing ID', group: 'Identifier' },
  { key: 'mobile', label: 'Mobile', group: 'Identifier' },
  { key: 'referenceNumber', label: 'Reference / Proposal Number', group: 'Identifier' },
  { key: 'email', label: 'Email (optional — may come from verification JSON)', group: 'Contact' },
  { key: 'amount', label: 'Amount', group: 'Billing' },
  { key: 'date', label: 'Bill Date', group: 'Billing' },
  { key: 'testDate', label: 'Test Date', group: 'Billing' },
  { key: 'corporateClient', label: 'Corporate Client', group: 'Organization' },
  { key: 'company', label: 'Company', group: 'Organization' },
  { key: 'centre', label: 'Centre', group: 'Organization' },
  { key: 'tpa', label: 'TPA / Insurer', group: 'Organization' },
  { key: 'insurer', label: 'Insurer', group: 'Organization' },
  { key: 'visit', label: 'Visit', group: 'Billing' },
  { key: 'product', label: 'Product / Policy', group: 'Other' },
  { key: 'invoiceNumber', label: 'Invoice Number', group: 'Other' },
  { key: 'status', label: 'Status', group: 'Other' },
];

export const FIELD_ALIASES: Record<StandardField, string[]> = {
  billingId: ['billing id', 'billingid', 'bill id', 'bill no', 'bill number', 'billing number'],
  uhid: ['uhid', 'uh id', 'patient id', 'patient uhid', 'hospital id'],
  caseId: ['case id', 'caseid', 'case no', 'case number', 'case #'],
  proposalId: ['proposal id', 'proposalid', 'proposal no', 'proposal number', 'proposal #'],
  leadId: ['lead id', 'leadid', 'lead no', 'lead number', 'lead #'],
  customerName: [
    'patient', 'patient name', 'customer name', 'customer', 'name', 'client name',
    'client', 'insured name', 'member name',
  ],
  email: ['email', 'email id', 'customer email', 'mail', 'e-mail', 'email address'],
  mobile: ['mobile', 'mobile no', 'mobile number', 'phone', 'phone no', 'contact', 'cell'],
  amount: ['amount', 'amt', 'premium', 'total', 'value', 'sum', 'price', 'payment', 'bill amount'],
  date: ['date', 'bill date', 'billing date', 'transaction date', 'payment date', 'invoice date'],
  testDate: ['test date', 'testdate', 'service date', 'visit date', 'appointment date'],
  corporateClient: ['corporate client', 'corp client', 'corp. client', 'corp client name', 'corporate'],
  tpa: ['tpa', 'tpa name', 'third party administrator'],
  insurer: ['insurer', 'insurance company', 'insurance', 'insurer name'],
  company: ['company', 'company name', 'org', 'organization'],
  centre: ['centre', 'center', 'branch', 'location', 'centre name', 'center name'],
  visit: ['visit', 'visit no', 'visit number', 'visit type'],
  product: ['product', 'policy', 'plan', 'product name', 'policy name', 'test', 'test name'],
  referenceNumber: ['reference', 'reference number', 'ref no', 'ref number', 'ref', 'proposal ref'],
  invoiceNumber: ['invoice', 'invoice number', 'invoice no', 'invoice id'],
  status: ['status', 'payment status', 'bill status', 'visit status'],
};

export function createDefaultRowFields(): Pick<
  BillingRow,
  'notes' | 'decision' | 'reviewed' | 'duplicateStatus' | 'missingCategory' | 'correctionStatus' | 'ignored' | 'riskLevel'
> {
  return {
    notes: [],
    decision: 'pending',
    reviewed: false,
    duplicateStatus: 'none',
    missingCategory: 'none',
    correctionStatus: 'none',
    ignored: false,
    riskLevel: 'none',
  };
}
