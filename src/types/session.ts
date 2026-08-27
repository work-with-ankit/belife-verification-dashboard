import type { AuditEntry, MasterMapping, ReviewDecision } from './audit';
import type { BillingFileState, BillingRow, ColumnMapping } from './billing';
import type { VerificationFile } from './verification';

export const SESSION_SCHEMA_VERSION = 2;

export interface SessionData {
  schemaVersion: number;
  billingFile: BillingFileState | null;
  originalRows: BillingRow[];
  workingRows: BillingRow[];
  columnMapping: ColumnMapping;
  mappingConfirmed: boolean;
  verificationResults: VerificationFile | null;
  verificationLinks: Record<string, string>;
  unmatchedVerificationRecordIds: string[];
  reviewDecisions: ReviewDecision[];
  masterMappings: MasterMapping[];
  auditLog: AuditEntry[];
  reviewer: string;
  gmailAccount: string;
  billingMonth: string;
  reviewStarted: boolean;
  savedAt: string;
}
