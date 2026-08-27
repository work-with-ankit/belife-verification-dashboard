import * as XLSX from 'xlsx';
import type { AppState } from '../context/appReducer';
import type { AuditEntry } from '../types/audit';
import type { BillingRow } from '../types/billing';
import { cellToString, downloadBlob } from '../utils/format';

export interface CleanExportOptions {
  includePending?: boolean;
  excludeIgnored?: boolean;
}

function getExportCellValue(row: BillingRow, header: string, options: CleanExportOptions): string | number | null {
  if (options.excludeIgnored && (row.ignored || row.correctionStatus === 'ignored')) {
    return null;
  }
  const useCorrection =
    row.correctionStatus === 'approved' ||
    (options.includePending && row.correctionStatus === 'pending');
  if (useCorrection && row.cells[header] !== undefined) {
    return row.cells[header] ?? null;
  }
  return row.originalCells[header] ?? row.cells[header] ?? null;
}

export function exportCleanBilling(state: AppState, options: CleanExportOptions = {}): void {
  if (!state.billingFile) {
    throw new Error('No billing file loaded.');
  }

  const { headers } = state.billingFile;
  const rows = state.workingRows
    .filter((row) => {
      if (options.excludeIgnored && (row.ignored || row.correctionStatus === 'ignored')) {
        return false;
      }
      return true;
    })
    .map((row) => {
      const obj: Record<string, string | number | null> = {};
      for (const header of headers) {
        obj[header] = getExportCellValue(row, header, options);
      }
      return obj;
    });

  const ws = XLSX.utils.json_to_sheet(rows, { header: headers });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, state.billingFile.sheetName || 'Billing');

  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([wbout], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const monthSlug = state.billingMonth.replace(/\s+/g, '_');
  downloadBlob(blob, `Billing_Clean_${monthSlug}.xlsx`);
}

export function exportAuditFile(state: AppState): void {
  const auditRows = state.auditLog.map((entry) => {
    const verification = state.verificationResults?.records.find(
      (r) => r.matchedBillingRowId === entry.billingRowId || r.billingRowId === entry.billingRowId
    );
    return {
      Row: entry.rowNumber,
      ID: entry.billingRowId,
      Field: entry.field,
      'Verification Status': verification?.status ?? '',
      'Source Email': verification?.email ?? verification?.gmailValues?.email ?? '',
      Reference: verification?.referenceNumber ?? '',
      Confidence: verification?.confidence ?? '',
      'Original Value': entry.originalValue,
      'Previous Working Value': entry.previousWorkingValue,
      'Corrected Value': entry.newValue,
      Action: entry.action,
      Reviewer: entry.reviewer,
      Timestamp: entry.timestamp,
      Source: entry.source,
      Remarks: entry.note,
    };
  });

  const ws = XLSX.utils.json_to_sheet(auditRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Audit Log');

  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([wbout], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const monthSlug = state.billingMonth.replace(/\s+/g, '_');
  downloadBlob(blob, `Billing_Audit_${monthSlug}.xlsx`);
}

export interface ReviewSummary {
  billingMonth: string;
  reviewer: string;
  gmailAccount: string;
  exportedAt: string;
  totalRows: number;
  fullyMatched: number;
  mismatches: number;
  highRisk: number;
  reviewRequired: number;
  noEmailFound: number;
  selfIgnored: number;
  correctedRecords: number;
  pendingApproval: number;
  missingEntries: number;
  duplicates: number;
}

export function buildReviewSummary(state: AppState, stats: ReviewSummaryStats): ReviewSummary {
  return {
    billingMonth: state.billingMonth,
    reviewer: state.reviewer,
    gmailAccount: state.gmailAccount,
    exportedAt: new Date().toISOString(),
    totalRows: stats.totalRows,
    fullyMatched: stats.fullyMatched,
    mismatches: stats.mismatches,
    highRisk: stats.highRisk,
    reviewRequired: stats.reviewRequired,
    noEmailFound: stats.noEmailFound,
    selfIgnored: stats.selfIgnored,
    correctedRecords: stats.correctedRecords,
    pendingApproval: stats.pendingApproval,
    missingEntries: stats.missingEntries,
    duplicates: stats.duplicates,
  };
}

export interface ReviewSummaryStats {
  totalRows: number;
  fullyMatched: number;
  mismatches: number;
  highRisk: number;
  reviewRequired: number;
  noEmailFound: number;
  selfIgnored: number;
  selfCount?: number;
  ignoredCount?: number;
  correctedRecords: number;
  pendingApproval: number;
  missingEntries: number;
  duplicates: number;
  highRiskUnresolved?: number;
  manualReviewUnresolved?: number;
}

export interface ExportPreflightSummary {
  totalBillingRows: number;
  approvedCorrections: number;
  pendingCorrections: number;
  highRiskUnresolved: number;
  manualReviewUnresolved: number;
  selfRows: number;
  ignoredRows: number;
  rowsToExport: number;
  rowsExcluded: number;
}

export function buildExportPreflight(
  state: AppState,
  stats: ReviewSummaryStats,
  options: CleanExportOptions
): ExportPreflightSummary {
  let rowsToExport = 0;
  let rowsExcluded = 0;
  let approvedCorrections = 0;
  let pendingCorrections = 0;

  for (const row of state.workingRows) {
    if (options.excludeIgnored && (row.ignored || row.correctionStatus === 'ignored')) {
      rowsExcluded++;
      continue;
    }
    rowsToExport++;
    if (row.correctionStatus === 'approved') approvedCorrections++;
    if (row.correctionStatus === 'pending') pendingCorrections++;
  }

  return {
    totalBillingRows: stats.totalRows,
    approvedCorrections,
    pendingCorrections,
    highRiskUnresolved: stats.highRiskUnresolved ?? 0,
    manualReviewUnresolved: stats.manualReviewUnresolved ?? 0,
    selfRows: stats.selfCount ?? 0,
    ignoredRows: stats.ignoredCount ?? 0,
    rowsToExport,
    rowsExcluded,
  };
}

export function exportReviewSummary(state: AppState, stats: ReviewSummaryStats): void {
  const summary = buildReviewSummary(state, stats);
  const monthSlug = state.billingMonth.replace(/\s+/g, '_');
  const blob = new Blob([JSON.stringify(summary, null, 2)], { type: 'application/json' });
  downloadBlob(blob, `Review_Summary_${monthSlug}.json`);
}

export function getOriginalValue(row: BillingRow, field: string): string {
  return cellToString(row.originalCells[field]);
}

export function getWorkingValue(row: BillingRow, field: string): string {
  return cellToString(row.cells[field]);
}

export function auditEntryToExportRow(entry: AuditEntry): Record<string, string | number> {
  return {
    Row: entry.rowNumber,
    ID: entry.billingRowId,
    Field: entry.field,
    'Original Value': entry.originalValue,
    'Corrected Value': entry.newValue,
    Action: entry.action,
    Reviewer: entry.reviewer,
    Timestamp: entry.timestamp,
    Remarks: entry.note,
  };
}
