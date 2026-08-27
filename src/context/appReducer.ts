import type { AuditAction, AuditEntry, MasterMapping, ReviewDecision } from '../types/audit';
import type {
  BillingFileState,
  BillingRow,
  ColumnMapping,
  StandardField,
} from '../types/billing';
import type { VerificationFile, VerificationRecord } from '../types/verification';
import type { SessionData } from '../types/session';
import { getDefaultBillingMonth, generateId, formatTimestamp } from '../utils/format';
import { regenerateRowIds } from '../services/excelService';
import { initializeReview, getVerificationForBillingRow } from '../services/matchingService';
import { getRowFieldValue, getRowEmail, getMismatchLabel } from '../utils/matching';
import { aggregateDashboardStats } from '../utils/rowClassification';
import { createDefaultRowFields } from '../types/billing';

export interface AppState {
  billingFile: BillingFileState | null;
  originalRows: BillingRow[];
  workingRows: BillingRow[];
  columnMapping: ColumnMapping;
  mappingConfirmed: boolean;
  verificationResults: VerificationFile | null;
  reviewDecisions: ReviewDecision[];
  masterMappings: MasterMapping[];
  auditLog: AuditEntry[];
  reviewer: string;
  gmailAccount: string;
  billingMonth: string;
  reviewStarted: boolean;
  verificationLinks: Record<string, string>;
  unmatchedVerificationRecordIds: string[];
  error: string | null;
  sessionDirty: boolean;
}

export type AppAction =
  | { type: 'SET_REVIEWER'; payload: string }
  | { type: 'SET_GMAIL_ACCOUNT'; payload: string }
  | { type: 'SET_BILLING_MONTH'; payload: string }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'LOAD_BILLING'; payload: { billingFile: BillingFileState; originalRows: BillingRow[]; workingRows: BillingRow[] } }
  | { type: 'SET_COLUMN_MAPPING'; payload: ColumnMapping }
  | { type: 'CONFIRM_MAPPING' }
  | { type: 'LOAD_VERIFICATION'; payload: VerificationFile }
  | { type: 'START_REVIEW' }
  | { type: 'ACCEPT_GMAIL'; payload: { rowId: string; field: string; gmailValue: string; note?: string } }
  | { type: 'KEEP_EXCEL'; payload: { rowId: string; field: string; note?: string } }
  | { type: 'MANUAL_EDIT'; payload: { rowId: string; field: string; newValue: string; note?: string } }
  | { type: 'ADD_NOTE'; payload: { rowId: string; note: string } }
  | { type: 'MARK_REVIEWED'; payload: { rowId: string } }
  | { type: 'BULK_ACCEPT_GMAIL'; payload: { rowIds: string[]; field: string } }
  | { type: 'BULK_KEEP_EXCEL'; payload: { rowIds: string[]; field: string } }
  | { type: 'BULK_MARK_REVIEWED'; payload: { rowIds: string[] } }
  | { type: 'MARK_DUPLICATE'; payload: { rowId: string; groupId: string; note?: string } }
  | { type: 'KEEP_DUPLICATE'; payload: { rowId: string; groupId: string; note?: string } }
  | { type: 'SET_MASTER_RECORD'; payload: { rowId: string; groupId: string; note?: string } }
  | { type: 'IGNORE_MISSING'; payload: { rowId: string; reason: string } }
  | { type: 'ADD_MISSING_TO_REVIEW'; payload: { record: VerificationRecord } }
  | { type: 'CREATE_MANUAL_ROW'; payload: { record: VerificationRecord } }
  | { type: 'ADD_MASTER_MAPPING'; payload: Omit<MasterMapping, 'id' | 'createdAt'> }
  | { type: 'UPDATE_MASTER_MAPPING'; payload: MasterMapping }
  | { type: 'DELETE_MASTER_MAPPING'; payload: string }
  | { type: 'APPLY_MASTER_MAPPING'; payload: { mappingId: string } }
  | { type: 'APPROVE_CORRECTION'; payload: { rowId: string; note?: string } }
  | { type: 'IGNORE_ROW'; payload: { rowId: string; reason?: string } }
  | { type: 'UNIGNORE_ROW'; payload: { rowId: string } }
  | { type: 'MARK_CORRECT'; payload: { rowId: string; note?: string } }
  | { type: 'IGNORE_VERIFICATION_RECORD'; payload: { record: VerificationRecord; reason: string } }
  | { type: 'RESTORE_SESSION'; payload: SessionData }
  | { type: 'SESSION_SAVED' }
  | { type: 'RESET' };

const SESSION_DIRTY_ACTIONS = new Set<AppAction['type']>([
  'ACCEPT_GMAIL',
  'KEEP_EXCEL',
  'MANUAL_EDIT',
  'ADD_NOTE',
  'MARK_REVIEWED',
  'BULK_ACCEPT_GMAIL',
  'BULK_KEEP_EXCEL',
  'BULK_MARK_REVIEWED',
  'MARK_DUPLICATE',
  'KEEP_DUPLICATE',
  'SET_MASTER_RECORD',
  'IGNORE_MISSING',
  'ADD_MISSING_TO_REVIEW',
  'CREATE_MANUAL_ROW',
  'ADD_MASTER_MAPPING',
  'UPDATE_MASTER_MAPPING',
  'DELETE_MASTER_MAPPING',
  'APPLY_MASTER_MAPPING',
  'APPROVE_CORRECTION',
  'IGNORE_ROW',
  'UNIGNORE_ROW',
  'MARK_CORRECT',
  'IGNORE_VERIFICATION_RECORD',
]);

export const initialState: AppState = {
  billingFile: null,
  originalRows: [],
  workingRows: [],
  columnMapping: {},
  mappingConfirmed: false,
  verificationResults: null,
  reviewDecisions: [],
  masterMappings: [],
  auditLog: [],
  reviewer: '',
  gmailAccount: 'u/0',
  billingMonth: getDefaultBillingMonth(),
  reviewStarted: false,
  verificationLinks: {},
  unmatchedVerificationRecordIds: [],
  error: null,
  sessionDirty: false,
};

function findRowIndex(rows: BillingRow[], rowId: string): number {
  return rows.findIndex((r) => r.rowId === rowId);
}

function createAuditEntry(
  state: AppState,
  params: {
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
): AuditEntry {
  return {
    auditId: generateId(),
    timestamp: formatTimestamp(),
    reviewer: state.reviewer,
    billingRowId: params.billingRowId,
    rowNumber: params.rowNumber,
    field: params.field,
    action: params.action,
    originalValue: params.originalValue,
    previousWorkingValue: params.previousWorkingValue,
    newValue: params.newValue,
    source: params.source,
    note: params.note,
  };
}

function addDecision(
  state: AppState,
  rowId: string,
  field: string,
  action: AuditAction,
  originalValue: string,
  newValue: string,
  note: string
): ReviewDecision {
  return {
    rowId,
    field,
    action,
    originalValue,
    newValue,
    timestamp: formatTimestamp(),
    reviewer: state.reviewer,
    note,
  };
}

function resolveColumnForField(state: AppState, fieldName: string): string | undefined {
  const mapping = state.columnMapping;
  for (const [stdField, col] of Object.entries(mapping)) {
    if (stdField === fieldName || col?.toLowerCase() === fieldName.toLowerCase()) {
      return col;
    }
  }
  const stdField = fieldName as StandardField;
  return mapping[stdField];
}

export function appReducer(state: AppState, action: AppAction): AppState {
  const next = appReducerCore(state, action);
  if (next === state) return state;
  if (
    action.type === 'SESSION_SAVED' ||
    action.type === 'RESTORE_SESSION' ||
    action.type === 'LOAD_BILLING' ||
    action.type === 'RESET'
  ) {
    return { ...next, sessionDirty: false };
  }
  if (SESSION_DIRTY_ACTIONS.has(action.type)) {
    return { ...next, sessionDirty: true };
  }
  return next;
}

function appReducerCore(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'SET_REVIEWER':
      return { ...state, reviewer: action.payload };
    case 'SET_GMAIL_ACCOUNT':
      return { ...state, gmailAccount: action.payload };
    case 'SET_BILLING_MONTH':
      return { ...state, billingMonth: action.payload };
    case 'SET_ERROR':
      return { ...state, error: action.payload };
    case 'LOAD_BILLING':
      return {
        ...state,
        billingFile: action.payload.billingFile,
        originalRows: action.payload.originalRows,
        workingRows: action.payload.workingRows,
        mappingConfirmed: false,
        reviewStarted: false,
        verificationLinks: {},
        unmatchedVerificationRecordIds: [],
        error: null,
      };
    case 'SET_COLUMN_MAPPING':
      return { ...state, columnMapping: action.payload, mappingConfirmed: false };
    case 'CONFIRM_MAPPING': {
      const workingRows = regenerateRowIds(state.workingRows, state.columnMapping);
      const originalRows = regenerateRowIds(state.originalRows, state.columnMapping);
      return {
        ...state,
        workingRows,
        originalRows,
        mappingConfirmed: true,
      };
    }
    case 'LOAD_VERIFICATION':
      return { ...state, verificationResults: action.payload, reviewStarted: false, verificationLinks: {}, error: null };
    case 'START_REVIEW': {
      if (!state.verificationResults || state.workingRows.length === 0) {
        return state;
      }
      const init = initializeReview(
        state.workingRows,
        state.verificationResults.records,
        state.columnMapping
      );
      return {
        ...state,
        reviewStarted: true,
        workingRows: init.workingRows,
        verificationLinks: init.verificationLinks,
        unmatchedVerificationRecordIds: init.unmatchedVerificationRecordIds,
        verificationResults: {
          ...state.verificationResults,
          records: init.records,
        },
      };
    }
    case 'ACCEPT_GMAIL': {
      const idx = findRowIndex(state.workingRows, action.payload.rowId);
      if (idx === -1) return state;
      const row = state.workingRows[idx];
      const col = resolveColumnForField(state, action.payload.field);
      if (!col) return state;

      const originalValue = String(row.originalCells[col] ?? '');
      const previousWorking = String(row.cells[col] ?? '');
      const newValue = action.payload.gmailValue;

      const workingRows = [...state.workingRows];
      workingRows[idx] = {
        ...row,
        cells: { ...row.cells, [col]: newValue },
        decision: 'accepted_gmail',
        correctionStatus: 'pending',
      };

      const audit = createAuditEntry(state, {
        billingRowId: row.rowId,
        rowNumber: row.sourceRowNumber,
        field: action.payload.field,
        action: 'Gmail value accepted',
        originalValue,
        previousWorkingValue: previousWorking,
        newValue,
        source: 'Gmail verification',
        note: action.payload.note ?? '',
      });

      return {
        ...state,
        workingRows,
        auditLog: [...state.auditLog, audit],
        reviewDecisions: [
          ...state.reviewDecisions,
          addDecision(state, row.rowId, action.payload.field, 'Gmail value accepted', originalValue, newValue, action.payload.note ?? ''),
        ],
      };
    }
    case 'KEEP_EXCEL': {
      const idx = findRowIndex(state.workingRows, action.payload.rowId);
      if (idx === -1) return state;
      const row = state.workingRows[idx];
      const col = resolveColumnForField(state, action.payload.field);
      if (!col) return state;

      const originalValue = String(row.originalCells[col] ?? '');
      const currentValue = String(row.cells[col] ?? '');

      const workingRows = [...state.workingRows];
      workingRows[idx] = { ...row, decision: 'kept_excel', correctionStatus: 'none' };

      const audit = createAuditEntry(state, {
        billingRowId: row.rowId,
        rowNumber: row.sourceRowNumber,
        field: action.payload.field,
        action: 'Excel value retained',
        originalValue,
        previousWorkingValue: currentValue,
        newValue: currentValue,
        source: 'Billing Excel',
        note: action.payload.note ?? '',
      });

      return {
        ...state,
        workingRows,
        auditLog: [...state.auditLog, audit],
        reviewDecisions: [
          ...state.reviewDecisions,
          addDecision(state, row.rowId, action.payload.field, 'Excel value retained', originalValue, currentValue, action.payload.note ?? ''),
        ],
      };
    }
    case 'MANUAL_EDIT': {
      const idx = findRowIndex(state.workingRows, action.payload.rowId);
      if (idx === -1) return state;
      const row = state.workingRows[idx];
      const col = resolveColumnForField(state, action.payload.field);
      if (!col) return state;

      const originalValue = String(row.originalCells[col] ?? '');
      const previousWorking = String(row.cells[col] ?? '');

      const workingRows = [...state.workingRows];
      workingRows[idx] = {
        ...row,
        cells: { ...row.cells, [col]: action.payload.newValue },
        decision: 'manual_edit',
        correctionStatus: 'pending',
      };

      const audit = createAuditEntry(state, {
        billingRowId: row.rowId,
        rowNumber: row.sourceRowNumber,
        field: action.payload.field,
        action: 'Manual edit',
        originalValue,
        previousWorkingValue: previousWorking,
        newValue: action.payload.newValue,
        source: 'Manual correction',
        note: action.payload.note ?? '',
      });

      return {
        ...state,
        workingRows,
        auditLog: [...state.auditLog, audit],
        reviewDecisions: [
          ...state.reviewDecisions,
          addDecision(state, row.rowId, action.payload.field, 'Manual edit', originalValue, action.payload.newValue, action.payload.note ?? ''),
        ],
      };
    }
    case 'ADD_NOTE': {
      const idx = findRowIndex(state.workingRows, action.payload.rowId);
      if (idx === -1) return state;
      const row = state.workingRows[idx];

      const workingRows = [...state.workingRows];
      workingRows[idx] = {
        ...row,
        notes: [...row.notes, action.payload.note],
        decision: row.decision === 'pending' ? 'note_only' : row.decision,
      };

      const audit = createAuditEntry(state, {
        billingRowId: row.rowId,
        rowNumber: row.sourceRowNumber,
        field: '(note)',
        action: 'Note added',
        originalValue: '',
        previousWorkingValue: '',
        newValue: action.payload.note,
        source: 'Reviewer',
        note: action.payload.note,
      });

      return {
        ...state,
        workingRows,
        auditLog: [...state.auditLog, audit],
      };
    }
    case 'MARK_REVIEWED': {
      const idx = findRowIndex(state.workingRows, action.payload.rowId);
      if (idx === -1) return state;
      const row = state.workingRows[idx];

      const workingRows = [...state.workingRows];
      workingRows[idx] = { ...row, reviewed: true };

      const audit = createAuditEntry(state, {
        billingRowId: row.rowId,
        rowNumber: row.sourceRowNumber,
        field: '(all)',
        action: 'Marked reviewed',
        originalValue: '',
        previousWorkingValue: '',
        newValue: 'reviewed',
        source: 'Reviewer',
        note: '',
      });

      return { ...state, workingRows, auditLog: [...state.auditLog, audit] };
    }
    case 'BULK_ACCEPT_GMAIL': {
      let newState = state;
      for (const rowId of action.payload.rowIds) {
        const recordId = state.verificationLinks[rowId];
        const record = state.verificationResults?.records.find((r) => r.recordId === recordId);
        if (!record) continue;
        const diff = record.differences[0];
        const field = diff?.field ?? action.payload.field;
        const gmailVal = diff ? String(diff.gmailValue ?? '') : String(record.gmailValues[field] ?? '');
        newState = appReducer(newState, {
          type: 'ACCEPT_GMAIL',
          payload: { rowId, field, gmailValue: gmailVal, note: 'Bulk action' },
        });
      }
      const bulkAudit = createAuditEntry(newState, {
        billingRowId: '(bulk)',
        rowNumber: 0,
        field: action.payload.field,
        action: 'Bulk Gmail accepted',
        originalValue: '',
        previousWorkingValue: '',
        newValue: `${action.payload.rowIds.length} rows`,
        source: 'Bulk action',
        note: `Accepted Gmail for ${action.payload.rowIds.length} rows`,
      });
      return { ...newState, auditLog: [...newState.auditLog, bulkAudit] };
    }
    case 'BULK_KEEP_EXCEL': {
      let newState = state;
      for (const rowId of action.payload.rowIds) {
        newState = appReducer(newState, {
          type: 'KEEP_EXCEL',
          payload: { rowId, field: action.payload.field, note: 'Bulk action' },
        });
      }
      const bulkAudit = createAuditEntry(newState, {
        billingRowId: '(bulk)',
        rowNumber: 0,
        field: action.payload.field,
        action: 'Bulk Excel kept',
        originalValue: '',
        previousWorkingValue: '',
        newValue: `${action.payload.rowIds.length} rows`,
        source: 'Bulk action',
        note: `Kept Excel for ${action.payload.rowIds.length} rows`,
      });
      return { ...newState, auditLog: [...newState.auditLog, bulkAudit] };
    }
    case 'BULK_MARK_REVIEWED': {
      let newState = state;
      for (const rowId of action.payload.rowIds) {
        newState = appReducer(newState, { type: 'MARK_REVIEWED', payload: { rowId } });
      }
      const bulkAudit = createAuditEntry(newState, {
        billingRowId: '(bulk)',
        rowNumber: 0,
        field: '(all)',
        action: 'Bulk marked reviewed',
        originalValue: '',
        previousWorkingValue: '',
        newValue: `${action.payload.rowIds.length} rows`,
        source: 'Bulk action',
        note: '',
      });
      return { ...newState, auditLog: [...newState.auditLog, bulkAudit] };
    }
    case 'MARK_DUPLICATE': {
      const idx = findRowIndex(state.workingRows, action.payload.rowId);
      if (idx === -1) return state;
      const row = state.workingRows[idx];
      const workingRows = [...state.workingRows];
      workingRows[idx] = {
        ...row,
        duplicateStatus: 'marked_duplicate',
        duplicateGroupId: action.payload.groupId,
      };
      const audit = createAuditEntry(state, {
        billingRowId: row.rowId,
        rowNumber: row.sourceRowNumber,
        field: '(duplicate)',
        action: 'Duplicate marked',
        originalValue: '',
        previousWorkingValue: '',
        newValue: action.payload.groupId,
        source: 'Duplicate review',
        note: action.payload.note ?? '',
      });
      return { ...state, workingRows, auditLog: [...state.auditLog, audit] };
    }
    case 'KEEP_DUPLICATE': {
      const idx = findRowIndex(state.workingRows, action.payload.rowId);
      if (idx === -1) return state;
      const row = state.workingRows[idx];
      const workingRows = [...state.workingRows];
      workingRows[idx] = {
        ...row,
        duplicateStatus: 'kept',
        duplicateGroupId: action.payload.groupId,
      };
      const audit = createAuditEntry(state, {
        billingRowId: row.rowId,
        rowNumber: row.sourceRowNumber,
        field: '(duplicate)',
        action: 'Duplicate kept',
        originalValue: '',
        previousWorkingValue: '',
        newValue: action.payload.groupId,
        source: 'Duplicate review',
        note: action.payload.note ?? '',
      });
      return { ...state, workingRows, auditLog: [...state.auditLog, audit] };
    }
    case 'SET_MASTER_RECORD': {
      const idx = findRowIndex(state.workingRows, action.payload.rowId);
      if (idx === -1) return state;
      const row = state.workingRows[idx];
      const workingRows = state.workingRows.map((r) => {
        if (r.duplicateGroupId === action.payload.groupId) {
          return {
            ...r,
            duplicateStatus: r.rowId === action.payload.rowId ? ('master' as const) : r.duplicateStatus,
          };
        }
        return r;
      });
      workingRows[idx] = {
        ...row,
        duplicateStatus: 'master',
        duplicateGroupId: action.payload.groupId,
      };
      const audit = createAuditEntry(state, {
        billingRowId: row.rowId,
        rowNumber: row.sourceRowNumber,
        field: '(duplicate)',
        action: 'Master record selected',
        originalValue: '',
        previousWorkingValue: '',
        newValue: action.payload.groupId,
        source: 'Duplicate review',
        note: action.payload.note ?? '',
      });
      return { ...state, workingRows, auditLog: [...state.auditLog, audit] };
    }
    case 'IGNORE_MISSING': {
      const idx = findRowIndex(state.workingRows, action.payload.rowId);
      if (idx === -1) return state;
      const row = state.workingRows[idx];
      const workingRows = [...state.workingRows];
      workingRows[idx] = { ...row, ignoredWithReason: action.payload.reason };
      const audit = createAuditEntry(state, {
        billingRowId: row.rowId,
        rowNumber: row.sourceRowNumber,
        field: '(missing)',
        action: 'Missing entry ignored',
        originalValue: '',
        previousWorkingValue: '',
        newValue: action.payload.reason,
        source: 'Missing entries review',
        note: action.payload.reason,
      });
      return { ...state, workingRows, auditLog: [...state.auditLog, audit] };
    }
    case 'ADD_MISSING_TO_REVIEW': {
      const record = action.payload.record;
      const existing = state.workingRows.find(
        (r) => r.rowId === (record.billingRowId ?? record.recordId)
      );
      if (existing) return state;

      const audit = createAuditEntry(state, {
        billingRowId: record.billingRowId ?? record.recordId,
        rowNumber: 0,
        field: '(missing)',
        action: 'Missing entry added',
        originalValue: '',
        previousWorkingValue: '',
        newValue: record.email ?? record.uhid ?? record.recordId,
        source: 'Gmail verification',
        note: 'Added to review queue',
      });
      return { ...state, auditLog: [...state.auditLog, audit] };
    }
    case 'CREATE_MANUAL_ROW': {
      const record = action.payload.record;
      if (!state.billingFile) return state;

      const headers = state.billingFile.headers;
      const cells: Record<string, string | number | null> = {};
      for (const h of headers) {
        cells[h] = null;
      }

      const emailCol = state.columnMapping.email;
      const amountCol = state.columnMapping.amount;
      const nameCol = state.columnMapping.customerName;
      const uhidCol = state.columnMapping.uhid;
      const caseCol = state.columnMapping.caseId;
      const proposalCol = state.columnMapping.proposalId;
      const dateCol = state.columnMapping.date ?? state.columnMapping.testDate;

      if (emailCol && record.email) cells[emailCol] = record.email;
      if (nameCol) {
        const name = record.patientName ?? record.gmailValues.customerName ?? record.gmailValues.patientName;
        if (name) cells[nameCol] = String(name);
      }
      if (uhidCol && record.uhid) cells[uhidCol] = record.uhid;
      if (caseCol && record.caseId) cells[caseCol] = record.caseId;
      if (proposalCol && record.proposalId) cells[proposalCol] = record.proposalId;
      if (amountCol && record.gmailValues.amount !== undefined) cells[amountCol] = record.gmailValues.amount;
      if (dateCol && record.gmailValues.date) cells[dateCol] = String(record.gmailValues.date);

      const sourceRowNumber = state.workingRows.length + 2;
      const newRow: BillingRow = {
        ...createDefaultRowFields(),
        sourceRowNumber,
        rowId: record.billingRowId ?? record.recordId,
        cells,
        originalCells: { ...cells },
        notes: ['Created during verification'],
        createdDuringVerification: true,
        missingCategory: 'missing_in_billing',
      };

      const audit = createAuditEntry(state, {
        billingRowId: record.billingRowId ?? record.recordId,
        rowNumber: sourceRowNumber,
        field: '(new row)',
        action: 'Manual row created',
        originalValue: '',
        previousWorkingValue: '',
        newValue: record.email ?? record.uhid ?? record.patientName ?? 'manual row',
        source: 'Missing entries review',
        note: 'Created during verification',
      });

      return {
        ...state,
        workingRows: [...state.workingRows, newRow],
        originalRows: [...state.originalRows, { ...newRow, originalCells: { ...cells } }],
        auditLog: [...state.auditLog, audit],
      };
    }
    case 'ADD_MASTER_MAPPING': {
      const mapping: MasterMapping = {
        ...action.payload,
        id: generateId(),
        createdAt: formatTimestamp(),
      };
      return { ...state, masterMappings: [...state.masterMappings, mapping] };
    }
    case 'UPDATE_MASTER_MAPPING':
      return {
        ...state,
        masterMappings: state.masterMappings.map((m) =>
          m.id === action.payload.id ? action.payload : m
        ),
      };
    case 'DELETE_MASTER_MAPPING':
      return {
        ...state,
        masterMappings: state.masterMappings.filter((m) => m.id !== action.payload),
      };
    case 'APPLY_MASTER_MAPPING': {
      const mapping = state.masterMappings.find((m) => m.id === action.payload.mappingId);
      if (!mapping || !state.billingFile) return state;

      const col = resolveColumnForField(state, mapping.field);
      if (!col) return state;

      let workingRows = [...state.workingRows];
      const newAudit: AuditEntry[] = [];
      const newDecisions: ReviewDecision[] = [];

      for (let i = 0; i < workingRows.length; i++) {
        const row = workingRows[i];
        if (row.reviewed || row.correctionStatus === 'approved') continue;
        const current = String(row.cells[col] ?? '');
        if (current !== mapping.sourceValue) continue;

        const originalValue = String(row.originalCells[col] ?? '');
        workingRows[i] = {
          ...row,
          cells: { ...row.cells, [col]: mapping.correctValue },
          decision: 'manual_edit',
          correctionStatus: 'pending',
        };

        newAudit.push(
          createAuditEntry(state, {
            billingRowId: row.rowId,
            rowNumber: row.sourceRowNumber,
            field: mapping.field,
            action: 'Mapping applied',
            originalValue,
            previousWorkingValue: current,
            newValue: mapping.correctValue,
            source: `Master mapping: ${mapping.id}`,
            note: mapping.notes,
          })
        );
        newDecisions.push(
          addDecision(state, row.rowId, mapping.field, 'Mapping applied', originalValue, mapping.correctValue, mapping.notes)
        );
      }

      return {
        ...state,
        workingRows,
        auditLog: [...state.auditLog, ...newAudit],
        reviewDecisions: [...state.reviewDecisions, ...newDecisions],
      };
    }
    case 'APPROVE_CORRECTION': {
      const idx = findRowIndex(state.workingRows, action.payload.rowId);
      if (idx === -1) return state;
      const row = state.workingRows[idx];
      const workingRows = [...state.workingRows];
      workingRows[idx] = { ...row, correctionStatus: 'approved', reviewed: true };
      const audit = createAuditEntry(state, {
        billingRowId: row.rowId,
        rowNumber: row.sourceRowNumber,
        field: '(correction)',
        action: 'Correction approved',
        originalValue: '',
        previousWorkingValue: '',
        newValue: 'approved',
        source: 'Reviewer',
        note: action.payload.note ?? '',
      });
      return { ...state, workingRows, auditLog: [...state.auditLog, audit] };
    }
    case 'IGNORE_ROW': {
      const idx = findRowIndex(state.workingRows, action.payload.rowId);
      if (idx === -1) return state;
      const row = state.workingRows[idx];
      const workingRows = [...state.workingRows];
      workingRows[idx] = {
        ...row,
        ignored: true,
        correctionStatus: 'ignored',
        ignoredWithReason: action.payload.reason ?? 'Ignored by reviewer',
      };
      const audit = createAuditEntry(state, {
        billingRowId: row.rowId,
        rowNumber: row.sourceRowNumber,
        field: '(row)',
        action: 'Row ignored',
        originalValue: '',
        previousWorkingValue: '',
        newValue: action.payload.reason ?? 'ignored',
        source: 'Reviewer',
        note: action.payload.reason ?? '',
      });
      return { ...state, workingRows, auditLog: [...state.auditLog, audit] };
    }
    case 'UNIGNORE_ROW': {
      const idx = findRowIndex(state.workingRows, action.payload.rowId);
      if (idx === -1) return state;
      const row = state.workingRows[idx];
      const workingRows = [...state.workingRows];
      workingRows[idx] = {
        ...row,
        ignored: false,
        correctionStatus: 'none',
        ignoredWithReason: undefined,
      };
      const audit = createAuditEntry(state, {
        billingRowId: row.rowId,
        rowNumber: row.sourceRowNumber,
        field: '(row)',
        action: 'Row un-ignored',
        originalValue: '',
        previousWorkingValue: '',
        newValue: 'active',
        source: 'Reviewer',
        note: '',
      });
      return { ...state, workingRows, auditLog: [...state.auditLog, audit] };
    }
    case 'MARK_CORRECT': {
      const idx = findRowIndex(state.workingRows, action.payload.rowId);
      if (idx === -1) return state;
      const row = state.workingRows[idx];
      const workingRows = [...state.workingRows];
      workingRows[idx] = { ...row, reviewed: true, correctionStatus: 'approved' };
      const audit = createAuditEntry(state, {
        billingRowId: row.rowId,
        rowNumber: row.sourceRowNumber,
        field: '(row)',
        action: 'Marked correct',
        originalValue: '',
        previousWorkingValue: '',
        newValue: 'correct',
        source: 'Reviewer',
        note: action.payload.note ?? '',
      });
      return { ...state, workingRows, auditLog: [...state.auditLog, audit] };
    }
    case 'IGNORE_VERIFICATION_RECORD': {
      const record = action.payload.record;
      const audit = createAuditEntry(state, {
        billingRowId: record.recordId,
        rowNumber: 0,
        field: '(missing)',
        action: 'Missing entry ignored',
        originalValue: '',
        previousWorkingValue: '',
        newValue: action.payload.reason,
        source: 'Missing entries review',
        note: action.payload.reason,
      });
      return { ...state, auditLog: [...state.auditLog, audit] };
    }
    case 'RESTORE_SESSION':
      return {
        ...initialState,
        billingFile: action.payload.billingFile,
        originalRows: action.payload.originalRows,
        workingRows: action.payload.workingRows,
        columnMapping: action.payload.columnMapping,
        mappingConfirmed: action.payload.mappingConfirmed,
        verificationResults: action.payload.verificationResults,
        reviewDecisions: action.payload.reviewDecisions,
        masterMappings: action.payload.masterMappings,
        auditLog: action.payload.auditLog,
        reviewer: action.payload.reviewer,
        gmailAccount: action.payload.gmailAccount,
        billingMonth: action.payload.billingMonth,
        reviewStarted: action.payload.reviewStarted,
        verificationLinks: action.payload.verificationLinks ?? {},
        unmatchedVerificationRecordIds: action.payload.unmatchedVerificationRecordIds ?? [],
        error: null,
        sessionDirty: false,
      };
    case 'SESSION_SAVED':
      return { ...state, sessionDirty: false };
    case 'RESET':
      return { ...initialState, billingMonth: getDefaultBillingMonth() };
    default:
      return state;
  }
}

export function getVerificationForRow(
  state: AppState,
  rowId: string
): VerificationRecord | undefined {
  return getVerificationForBillingRow(
    rowId,
    state.verificationLinks,
    state.verificationResults?.records ?? []
  );
}

export function canStartReview(state: AppState): boolean {
  return Boolean(
    state.billingFile &&
      state.mappingConfirmed &&
      state.verificationResults &&
      state.workingRows.length > 0
  );
}

export function getSetupStatus(state: AppState): {
  hasBilling: boolean;
  hasMapping: boolean;
  hasVerification: boolean;
  reviewStarted: boolean;
  rowCount: number;
} {
  return {
    hasBilling: Boolean(state.billingFile),
    hasMapping: state.mappingConfirmed,
    hasVerification: Boolean(state.verificationResults),
    reviewStarted: state.reviewStarted,
    rowCount: state.workingRows.length,
  };
}

export function isReviewActive(state: AppState): boolean {
  return Boolean(
    state.reviewStarted &&
      state.billingFile &&
      state.mappingConfirmed &&
      state.verificationResults &&
      state.workingRows.length > 0
  );
}

export function computeStats(state: AppState) {
  const records = state.verificationResults?.records ?? [];
  const agg = aggregateDashboardStats(
    state.workingRows,
    state.columnMapping,
    (rowId) => getVerificationForRow(state, rowId),
    {
      unmatchedVerificationCount: state.unmatchedVerificationRecordIds.length,
      missingInBillingCount: records.filter((r) => r.status === 'missing_in_billing').length,
      duplicateCount:
        records.filter((r) => r.status === 'duplicate').length +
        state.workingRows.filter((r) => r.duplicateStatus === 'marked_duplicate').length,
      auditCount: state.auditLog.length,
    }
  );

  const pendingReview = agg.reviewRequired;
  const unresolved = agg.reviewRequired;
  const dashboardCount = state.reviewStarted ? agg.mismatches + agg.highRisk : agg.totalRows;
  const exactMatches = agg.fullyMatched;

  return {
    totalRows: agg.totalRows,
    gmailVerified: agg.gmailVerified,
    exactMatches,
    fullyMatched: agg.fullyMatched,
    mismatches: agg.mismatches,
    highRisk: agg.highRisk,
    reviewRequired: agg.reviewRequired,
    noEmailFound: agg.noEmailFound,
    selfCount: agg.selfCount,
    ignoredCount: agg.ignoredCount,
    selfIgnored: agg.selfIgnored,
    correctedRecords: agg.correctedRecords,
    pendingApproval: agg.pendingApproval,
    missingEntries: agg.missingEntries,
    duplicates: agg.duplicates,
    pendingReview,
    accepted: agg.accepted,
    kept: agg.kept,
    manuallyEdited: agg.manuallyEdited,
    notesAdded: agg.notesAdded,
    unresolved,
    dashboardCount,
    duplicateGroups: agg.duplicates,
    missingCount: agg.missingEntries,
    auditCount: agg.auditCount,
    highRiskUnresolved: agg.highRiskUnresolved,
    manualReviewUnresolved: agg.manualReviewUnresolved,
  };
}

export function getRowDisplayValues(
  state: AppState,
  rowId: string
): {
  billingValue: string;
  gmailValue: string;
  customer: string;
  email: string;
  billingId: string;
  uhid: string;
  billDate: string;
  corporateClient: string;
  company: string;
  centre: string;
  amount: string;
  match: string;
  risk: string;
  mismatch: string;
  correction: string;
} {
  const row = state.workingRows.find((r) => r.rowId === rowId);
  const verification = getVerificationForRow(state, rowId);
  const mapping = state.columnMapping;

  const amountExcel = row ? getRowFieldValue(row, mapping, 'amount') : '';
  const diff = verification?.differences[0];

  return {
    billingId: row ? getRowFieldValue(row, mapping, 'billingId') || row.rowId : '',
    uhid: row ? getRowFieldValue(row, mapping, 'uhid') || getRowFieldValue(row, mapping, 'caseId') : '',
    customer: row ? getRowFieldValue(row, mapping, 'customerName') : '',
    email: row ? getRowEmail(row, mapping, verification) : verification?.email ?? '',
    billDate: row ? getRowFieldValue(row, mapping, 'date') || getRowFieldValue(row, mapping, 'testDate') : '',
    corporateClient: row ? getRowFieldValue(row, mapping, 'corporateClient') : '',
    company: row ? getRowFieldValue(row, mapping, 'company') : '',
    centre: row ? getRowFieldValue(row, mapping, 'centre') : '',
    amount: amountExcel,
    billingValue: diff ? String(diff.billingValue ?? '') : amountExcel,
    gmailValue: diff
      ? String(diff.gmailValue ?? '')
      : verification?.gmailValues.amount !== undefined
        ? String(verification.gmailValues.amount)
        : '',
    match: row?.matchStatus ?? verification?.status ?? '—',
    risk: row?.riskLevel ?? 'none',
    mismatch: row ? getMismatchLabel(verification) : '—',
    correction: row ? (row.correctionStatus === 'pending' ? 'Pending' : row.correctionStatus === 'approved' ? 'Approved' : row.ignored ? 'Ignored' : row.decision === 'kept_excel' ? 'Kept Excel' : 'None') : '—',
  };
}
