export type VerificationStatus =
  | 'matched'
  | 'mismatch'
  | 'missing_in_billing'
  | 'missing_in_gmail'
  | 'duplicate'
  | 'manual_review';

export interface VerificationRecord {
  /** Stable internal id — always set after parsing */
  recordId: string;
  /** CSV/Excel row number from verification JSON (header = row 1, first data = row 2) */
  csvRowNumber?: number;
  billingRowId?: string;
  email?: string;
  uhid?: string;
  caseId?: string;
  proposalId?: string;
  leadId?: string;
  mobile?: string;
  patientName?: string;
  referenceNumber?: string;
  status: VerificationStatus;
  /** Original status string from verification JSON (e.g. matched_high, no_email) */
  originalStatus?: string;
  risk?: string;
  /** Field names that mismatched (real format: mismatches[]) */
  mismatchFields?: string[];
  mismatchDetail?: string;
  matchBy?: string;
  confidence: number;
  gmailValues: Record<string, string | number | null>;
  billingValues: Record<string, string | number | null>;
  differences: VerificationDifference[];
  mismatchField?: string;
  /** Preserved raw fields from verification JSON */
  rawFields?: Record<string, unknown>;
  matchMethod?: string;
  matchedBillingRowId?: string;
}

export interface VerificationDifference {
  field: string;
  billingValue: string | number | null;
  gmailValue: string | number | null;
}

export interface VerificationMetadata {
  billingMonth?: string;
  gmailAccount?: string;
  generatedAt?: string;
  sourceFile?: string;
  method?: string;
  note?: string;
}

export interface VerificationFile {
  metadata: VerificationMetadata;
  records: VerificationRecord[];
}

export const VERIFICATION_TEMPLATE: VerificationFile = {
  metadata: {
    billingMonth: 'December 2026',
    gmailAccount: 'u/0',
    generatedAt: '2026-12-10T10:30:00Z',
  },
  records: [
    {
      recordId: 'rec-001',
      billingRowId: 'UHID-1001',
      uhid: 'UHID-1001',
      patientName: 'Rajesh Sharma',
      email: 'rajesh.sharma@example.com',
      status: 'matched',
      confidence: 0.98,
      gmailValues: { email: 'rajesh.sharma@example.com', amount: 5000 },
      billingValues: { amount: 5000 },
      differences: [],
    },
    {
      recordId: 'rec-002',
      uhid: 'UHID-1003',
      patientName: 'Amit Kumar',
      email: 'amit.kumar@example.com',
      status: 'mismatch',
      confidence: 0.92,
      gmailValues: { email: 'amit.kumar@example.com', amount: 4500 },
      billingValues: { amount: 5000 },
      differences: [{ field: 'amount', billingValue: 5000, gmailValue: 4500 }],
      mismatchField: 'amount',
    },
    {
      recordId: 'rec-003',
      uhid: 'UHID-GMAIL-ONLY',
      patientName: 'Gmail Only Patient',
      email: 'missing.in.billing@example.com',
      status: 'missing_in_billing',
      confidence: 0.91,
      gmailValues: { email: 'missing.in.billing@example.com', amount: 2500 },
      billingValues: {},
      differences: [],
    },
  ],
};
