export type AuditAction =
  | 'Gmail value accepted'
  | 'Excel value retained'
  | 'Manual edit'
  | 'Note added'
  | 'Duplicate marked'
  | 'Duplicate kept'
  | 'Master record selected'
  | 'Missing entry added'
  | 'Missing entry ignored'
  | 'Manual row created'
  | 'Mapping applied'
  | 'Marked reviewed'
  | 'Bulk Gmail accepted'
  | 'Bulk Excel kept'
  | 'Bulk marked reviewed'
  | 'Correction approved'
  | 'Row ignored'
  | 'Row un-ignored'
  | 'Marked correct';

export interface AuditEntry {
  auditId: string;
  timestamp: string;
  reviewer: string;
  billingRowId: string;
  rowNumber: number;
  field: string;
  action: AuditAction;
  originalValue: string;
  previousWorkingValue: string;
  newValue: string;
  source: string;
  note: string;
}

export interface MasterMapping {
  id: string;
  field: string;
  sourceValue: string;
  correctValue: string;
  notes: string;
  createdBy: string;
  createdAt: string;
}

export interface ReviewDecision {
  rowId: string;
  field: string;
  action: AuditAction;
  originalValue: string;
  newValue: string;
  timestamp: string;
  reviewer: string;
  note: string;
}
