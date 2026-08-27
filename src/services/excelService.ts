import * as XLSX from 'xlsx';
import type { BillingFileState, BillingRow, ColumnMapping } from '../types/billing';
import { createDefaultRowFields } from '../types/billing';
import { generateRowId } from '../utils/matching';

export interface ParsedBillingFile {
  billingFile: BillingFileState;
  originalRows: BillingRow[];
  workingRows: BillingRow[];
}

function parseSheetRows(
  sheet: XLSX.WorkSheet,
  sheetName: string,
  fileName: string,
  mapping: ColumnMapping = {}
): ParsedBillingFile {
  const jsonData = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: null,
    raw: false,
  });

  if (jsonData.length === 0) {
    throw new Error('The uploaded file contains no data rows.');
  }

  const headers = Object.keys(jsonData[0]);
  if (headers.length === 0) {
    throw new Error('The uploaded file has no column headers.');
  }

  const originalRows: BillingRow[] = jsonData.map((row, index) => {
    const cells: Record<string, string | number | null> = {};
    for (const header of headers) {
      const val = row[header];
      if (val === null || val === undefined) {
        cells[header] = null;
      } else if (typeof val === 'number') {
        cells[header] = val;
      } else {
        cells[header] = String(val);
      }
    }

    const sourceRowNumber = index + 2; // 1-based, +1 for header row
    const tempRow = { sourceRowNumber, cells };
    const rowId = generateRowId(tempRow, mapping);

    return {
      sourceRowNumber,
      rowId,
      cells: { ...cells },
      originalCells: { ...cells },
      ...createDefaultRowFields(),
    };
  });

  const billingFile: BillingFileState = {
    fileName,
    headers,
    sheetName,
  };

  return {
    billingFile,
    originalRows,
    workingRows: originalRows.map((r) => ({
      ...r,
      cells: { ...r.cells },
      originalCells: { ...r.originalCells },
      notes: [...r.notes],
    })),
  };
}

export async function parseBillingFile(
  file: File,
  mapping: ColumnMapping = {}
): Promise<ParsedBillingFile> {
  const ext = file.name.split('.').pop()?.toLowerCase();

  if (!ext || !['xlsx', 'xls', 'csv'].includes(ext)) {
    throw new Error('Unsupported file type. Please upload .xlsx, .xls, or .csv');
  }

  const buffer = await file.arrayBuffer();
  let workbook: XLSX.WorkBook;

  try {
    workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  } catch {
    throw new Error('Failed to parse the file. It may be corrupted or in an unsupported format.');
  }

  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('The workbook contains no sheets.');
  }

  const sheet = workbook.Sheets[sheetName];
  return parseSheetRows(sheet, sheetName, file.name, mapping);
}

export function regenerateRowIds(
  rows: BillingRow[],
  mapping: ColumnMapping
): BillingRow[] {
  return rows.map((row) => ({
    ...row,
    rowId: generateRowId(row, mapping),
  }));
}
