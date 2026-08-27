import { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { formatDisplayDate, downloadBlob } from '../utils/format';
import * as XLSX from 'xlsx';

export function AuditLogPage() {
  const { state } = useApp();
  const [reviewerFilter, setReviewerFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [rowFilter, setRowFilter] = useState('');
  const [fieldFilter, setFieldFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [searchText, setSearchText] = useState('');

  const reviewers = useMemo(() => {
    return [...new Set(state.auditLog.map((a) => a.reviewer))].filter(Boolean);
  }, [state.auditLog]);

  const actions = useMemo(() => {
    return [...new Set(state.auditLog.map((a) => a.action))];
  }, [state.auditLog]);

  const filtered = useMemo(() => {
    return state.auditLog.filter((entry) => {
      if (reviewerFilter && entry.reviewer !== reviewerFilter) return false;
      if (actionFilter && entry.action !== actionFilter) return false;
      if (rowFilter && !entry.billingRowId.includes(rowFilter) && String(entry.rowNumber) !== rowFilter) return false;
      if (fieldFilter && !entry.field.toLowerCase().includes(fieldFilter.toLowerCase())) return false;
      if (dateFilter && !entry.timestamp.startsWith(dateFilter)) return false;
      if (searchText) {
        const q = searchText.toLowerCase();
        const hay = `${entry.reviewer} ${entry.billingRowId} ${entry.field} ${entry.action} ${entry.originalValue} ${entry.previousWorkingValue} ${entry.newValue} ${entry.source} ${entry.note}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.auditLog, reviewerFilter, actionFilter, rowFilter, fieldFilter, dateFilter, searchText]);

  const clearFilters = () => {
    setReviewerFilter('');
    setActionFilter('');
    setRowFilter('');
    setFieldFilter('');
    setDateFilter('');
    setSearchText('');
  };

  const handleExportJson = () => {
    const monthSlug = state.billingMonth.replace(/\s+/g, '_');
    const blob = new Blob([JSON.stringify(filtered, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `Audit_Log_Export_${monthSlug}.json`);
  };

  const handleExportXlsx = () => {
    const rows = filtered.map((entry) => ({
      Timestamp: entry.timestamp,
      Reviewer: entry.reviewer,
      Row: entry.rowNumber,
      ID: entry.billingRowId,
      Field: entry.field,
      Action: entry.action,
      'Original Value': entry.originalValue,
      'Previous Working Value': entry.previousWorkingValue,
      'New Value': entry.newValue,
      Source: entry.source,
      Remarks: entry.note,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Audit Log');
    const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const monthSlug = state.billingMonth.replace(/\s+/g, '_');
    downloadBlob(blob, `Audit_Log_Export_${monthSlug}.xlsx`);
  };

  return (
    <div className="page audit-page">
      <h2 className="page-title">Audit Log</h2>
      <p className="muted">{state.auditLog.length} total entries · {filtered.length} shown</p>

      <div className="filter-bar">
        <input
          type="search"
          placeholder="Search all fields…"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
        />
        <select value={reviewerFilter} onChange={(e) => setReviewerFilter(e.target.value)}>
          <option value="">All reviewers</option>
          {reviewers.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        <select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)}>
          <option value="">All actions</option>
          {actions.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        <input type="text" placeholder="Row / ID" value={rowFilter} onChange={(e) => setRowFilter(e.target.value)} />
        <input type="text" placeholder="Field" value={fieldFilter} onChange={(e) => setFieldFilter(e.target.value)} />
        <input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} />
        <button type="button" className="btn btn-outline btn-sm" onClick={clearFilters}>Clear</button>
        <button type="button" className="btn btn-outline" onClick={handleExportJson}>Export JSON</button>
        <button type="button" className="btn btn-outline" onClick={handleExportXlsx}>Export XLSX</button>
      </div>

      <div className="table-wrap">
        <table className="data-table audit-table">
          <thead>
            <tr>
              <th>Timestamp</th>
              <th>Reviewer</th>
              <th>Row #</th>
              <th>ID</th>
              <th>Field</th>
              <th>Action</th>
              <th>Original</th>
              <th>Previous</th>
              <th>New</th>
              <th>Source</th>
              <th>Note</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={11} className="empty">No audit entries match filters.</td></tr>
            ) : filtered.map((entry) => (
              <tr key={entry.auditId}>
                <td>{formatDisplayDate(entry.timestamp)}</td>
                <td>{entry.reviewer}</td>
                <td>{entry.rowNumber || '—'}</td>
                <td>{entry.billingRowId}</td>
                <td>{entry.field}</td>
                <td>{entry.action}</td>
                <td className="truncate">{entry.originalValue}</td>
                <td className="truncate">{entry.previousWorkingValue}</td>
                <td className="truncate">{entry.newValue}</td>
                <td>{entry.source}</td>
                <td className="truncate">{entry.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
