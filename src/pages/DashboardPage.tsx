import { useMemo, useState, useEffect, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { getVerificationForRow, getRowDisplayValues, canStartReview } from '../context/appReducer';
import { RowReviewButton } from '../components/review/RowReviewModal';
import { BulkAcceptConfirmModal, type BulkAcceptPreview } from '../components/review/BulkAcceptConfirmModal';
import { SetupBanner } from '../components/layout/SetupBanner';
import { requireReviewer } from '../utils/validation';
import {
  EMPTY_DASHBOARD_FILTERS,
  rowPassesDashboardFilters,
  collectUniqueFieldValues,
  type DashboardFilters,
} from '../utils/matching';
import { classifyRow } from '../utils/rowClassification';
import { displayOrDash } from '../utils/normalize';

const CONFIDENCE_THRESHOLD = 0.9;
const PAGE_SIZE_OPTIONS = [50, 100, 250] as const;
const DEFAULT_PAGE_SIZE = 100;

function getEmptyTableMessage(
  state: ReturnType<typeof useApp>['state'],
  filteredCount: number,
  totalCount: number
): string {
  if (!state.billingFile) {
    return 'पहले Upload tab से billing Excel upload करें';
  }
  if (!state.mappingConfirmed || !state.verificationResults) {
    return 'Excel loaded — mapping confirm + verification JSON upload करें, फिर Review शुरू करें';
  }
  if (!state.reviewStarted) {
    return 'Review शुरू करें — Gmail matching initialize हो रहा है…';
  }
  if (filteredCount === 0 && totalCount > 0) {
    return 'No rows match current filters — click Clear to reset all filters';
  }
  return 'No rows match current filters';
}

function buildBulkAcceptPreview(
  state: ReturnType<typeof useApp>['state'],
  selectedIds: string[]
): BulkAcceptPreview {
  let eligibleCount = 0;
  let fieldsToChange = 0;
  let excludedHighRisk = 0;
  let excludedAmbiguous = 0;
  let excludedNoGmailValue = 0;

  for (const rowId of selectedIds) {
    const row = state.workingRows.find((r) => r.rowId === rowId);
    if (!row) continue;
    const verification = getVerificationForRow(state, rowId);
    const c = classifyRow(row, state.columnMapping, verification);

    if (c.highRisk) {
      excludedHighRisk++;
      continue;
    }
    if (
      c.matchCategory === 'ambiguous' ||
      c.matchCategory === 'matched_probable' ||
      c.matchCategory === 'manual_review'
    ) {
      excludedAmbiguous++;
      continue;
    }

    const diff = verification?.differences[0];
    const gmailVal = diff
      ? String(diff.gmailValue ?? '')
      : verification?.gmailValues.amount !== undefined
        ? String(verification.gmailValues.amount)
        : '';
    if (!gmailVal.trim()) {
      excludedNoGmailValue++;
      continue;
    }
    if (!verification || verification.confidence < CONFIDENCE_THRESHOLD) {
      excludedNoGmailValue++;
      continue;
    }

    eligibleCount++;
    fieldsToChange++;
  }

  return {
    selectedCount: selectedIds.length,
    eligibleCount,
    fieldsToChange,
    excludedHighRisk,
    excludedAmbiguous,
    excludedNoGmailValue,
  };
}

export function DashboardPage() {
  const { state, dispatch, stats } = useApp();
  const [filters, setFilters] = useState<DashboardFilters>(EMPTY_DASHBOARD_FILTERS);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkPreview, setBulkPreview] = useState<BulkAcceptPreview | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);

  useEffect(() => {
    if (canStartReview(state) && !state.reviewStarted) {
      dispatch({ type: 'START_REVIEW' });
    }
  }, [
    state.billingFile,
    state.mappingConfirmed,
    state.verificationResults,
    state.workingRows.length,
    state.reviewStarted,
    dispatch,
  ]);

  useEffect(() => {
    if (state.reviewStarted) {
      setFilters(EMPTY_DASHBOARD_FILTERS);
      setPage(1);
    }
  }, [state.reviewStarted]);

  const handleStartReview = () => {
    if (canStartReview(state)) {
      dispatch({ type: 'START_REVIEW' });
    }
  };

  const corporateClients = useMemo(
    () => collectUniqueFieldValues(state.workingRows, state.columnMapping, 'corporateClient'),
    [state.workingRows, state.columnMapping]
  );
  const companies = useMemo(
    () => collectUniqueFieldValues(state.workingRows, state.columnMapping, 'company'),
    [state.workingRows, state.columnMapping]
  );
  const centres = useMemo(
    () => collectUniqueFieldValues(state.workingRows, state.columnMapping, 'centre'),
    [state.workingRows, state.columnMapping]
  );

  const filteredRows = useMemo(() => {
    return state.workingRows.filter((row) => {
      const verification = getVerificationForRow(state, row.rowId);
      return rowPassesDashboardFilters(row, state.columnMapping, verification, filters);
    });
  }, [state.workingRows, state.columnMapping, state.verificationLinks, state.verificationResults, filters]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, safePage, pageSize]);

  useEffect(() => {
    setPage(1);
  }, [filters, pageSize]);

  const updateFilters = useCallback((next: DashboardFilters) => {
    setFilters(next);
    setPage(1);
  }, []);

  const reviewActionsEnabled = state.reviewStarted;

  const toggleSelect = (rowId: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      return next;
    });
  };

  const handleBulkAcceptClick = () => {
    const err = requireReviewer(state.reviewer);
    if (err) { setBulkError(err); return; }
    setBulkPreview(buildBulkAcceptPreview(state, [...selected]));
  };

  const confirmBulkAccept = () => {
    if (!bulkPreview) return;
    const eligible = [...selected].filter((rowId) => {
      const preview = buildBulkAcceptPreview(state, [rowId]);
      return preview.eligibleCount === 1;
    });
    dispatch({ type: 'BULK_ACCEPT_GMAIL', payload: { rowIds: eligible, field: 'amount' } });
    setSelected(new Set());
    setBulkPreview(null);
    setBulkError(null);
  };

  const handleBulkKeep = () => {
    const err = requireReviewer(state.reviewer);
    if (err) { setBulkError(err); return; }
    if (!window.confirm(`Keep Excel values for ${[...selected].length} selected rows?`)) return;
    dispatch({ type: 'BULK_KEEP_EXCEL', payload: { rowIds: [...selected], field: 'amount' } });
    setSelected(new Set());
    setBulkError(null);
  };

  const handleBulkReviewed = () => {
    const err = requireReviewer(state.reviewer);
    if (err) { setBulkError(err); return; }
    if (!window.confirm(`Mark ${[...selected].length} rows as reviewed?`)) return;
    dispatch({ type: 'BULK_MARK_REVIEWED', payload: { rowIds: [...selected] } });
    setSelected(new Set());
    setBulkError(null);
  };

  const handleApprove = (rowId: string) => {
    const err = requireReviewer(state.reviewer);
    if (err) { setBulkError(err); return; }
    dispatch({ type: 'APPROVE_CORRECTION', payload: { rowId } });
  };

  const handleIgnore = (rowId: string) => {
    const err = requireReviewer(state.reviewer);
    if (err) { setBulkError(err); return; }
    const reason = window.prompt('Reason for ignoring this row (optional):') ?? '';
    dispatch({ type: 'IGNORE_ROW', payload: { rowId, reason } });
  };

  const handleUnignore = (rowId: string) => {
    const err = requireReviewer(state.reviewer);
    if (err) { setBulkError(err); return; }
    dispatch({ type: 'UNIGNORE_ROW', payload: { rowId } });
  };

  const clearFilters = () => {
    setFilters(EMPTY_DASHBOARD_FILTERS);
    setPage(1);
  };

  const emptyMessage = getEmptyTableMessage(state, filteredRows.length, state.workingRows.length);

  return (
    <div className="page dashboard-page">
      <h2 className="page-title">2 · Dashboard</h2>

      <SetupBanner state={state} onStartReview={handleStartReview} />

      <div className="stats-grid">
        {[
          { label: 'Total Excel Records', value: stats.totalRows, highlight: true },
          { label: 'Fully Matched', value: stats.fullyMatched },
          { label: 'Mismatches', value: stats.mismatches },
          { label: 'High-Risk', value: stats.highRisk },
          { label: 'Review Required', value: stats.reviewRequired },
          { label: 'No Email Found', value: stats.noEmailFound },
          { label: 'SELF / Ignored', value: stats.selfIgnored },
          { label: 'Corrected Records', value: stats.correctedRecords },
          { label: 'Pending Approval', value: stats.pendingApproval },
        ].map((card) => (
          <div key={card.label} className={`stat-card ${card.highlight ? 'stat-card-primary' : ''}`}>
            <span className="stat-value">{card.value}</span>
            <span className="stat-label">{card.label}</span>
          </div>
        ))}
      </div>

      <div className="filter-panel card">
        <div className="filter-row">
          <input
            type="search"
            className="search-input"
            placeholder="🔍 Patient / UHID / Case ID / Mobile"
            value={filters.search}
            onChange={(e) => updateFilters({ ...filters, search: e.target.value })}
          />
          <select value={filters.matchStatus} onChange={(e) => updateFilters({ ...filters, matchStatus: e.target.value })}>
            <option value="">All — Match Status</option>
            <option value="matched">Matched</option>
            <option value="mismatch">Mismatch</option>
            <option value="manual_review">Manual Review</option>
            <option value="missing_in_gmail">Missing in Gmail</option>
            <option value="no_email">No Email</option>
            <option value="self_ignored">SELF / Ignored</option>
          </select>
          <select value={filters.risk} onChange={(e) => updateFilters({ ...filters, risk: e.target.value })}>
            <option value="">All — Risk</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
            <option value="none">None</option>
          </select>
          <input
            type="text"
            placeholder="Mismatch Type"
            value={filters.mismatchType}
            onChange={(e) => updateFilters({ ...filters, mismatchType: e.target.value })}
          />
        </div>
        <div className="filter-row">
          <select value={filters.corporateClient} onChange={(e) => updateFilters({ ...filters, corporateClient: e.target.value })}>
            <option value="">All — Corporate Client</option>
            {corporateClients.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          <select value={filters.company} onChange={(e) => updateFilters({ ...filters, company: e.target.value })}>
            <option value="">All — Company</option>
            {companies.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          <select value={filters.centre} onChange={(e) => updateFilters({ ...filters, centre: e.target.value })}>
            <option value="">All — Centre</option>
            {centres.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          <input
            type="text"
            placeholder="Bill Date"
            value={filters.billDate}
            onChange={(e) => updateFilters({ ...filters, billDate: e.target.value })}
          />
          <select value={filters.correctionStatus} onChange={(e) => updateFilters({ ...filters, correctionStatus: e.target.value })}>
            <option value="">All — Correction Status</option>
            <option value="None">None</option>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="Ignored">Ignored</option>
            <option value="Kept Excel">Kept Excel</option>
          </select>
          <button type="button" className="btn btn-outline btn-sm" onClick={clearFilters}>Clear</button>
        </div>
        <p className="filter-count muted">
          Showing {filteredRows.length} of {state.workingRows.length} records
          {paginatedRows.length < filteredRows.length ? ` (page ${safePage}/${totalPages}, ${pageSize} per page)` : ''}
        </p>
      </div>

      {reviewActionsEnabled && selected.size > 0 && (
        <div className="bulk-bar">
          <span>{selected.size} selected</span>
          <button type="button" className="btn btn-sm btn-primary" onClick={handleBulkAcceptClick}>
            Accept high-confidence Gmail corrections
          </button>
          <button type="button" className="btn btn-sm btn-secondary" onClick={handleBulkKeep}>
            Keep selected Excel
          </button>
          <button type="button" className="btn btn-sm btn-outline" onClick={handleBulkReviewed}>
            Mark selected reviewed
          </button>
        </div>
      )}
      {bulkError && <p className="error-msg">{bulkError}</p>}

      {bulkPreview && (
        <BulkAcceptConfirmModal
          preview={bulkPreview}
          onConfirm={confirmBulkAccept}
          onCancel={() => setBulkPreview(null)}
        />
      )}

      <div className="pagination-bar">
        <label>
          Page size:
          <select value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))}>
            {PAGE_SIZE_OPTIONS.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>
        <button type="button" className="btn btn-sm btn-outline" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>
          Prev
        </button>
        <span>Page {safePage} of {totalPages}</span>
        <button type="button" className="btn btn-sm btn-outline" disabled={safePage >= totalPages} onClick={() => setPage(safePage + 1)}>
          Next
        </button>
      </div>

      <div className="table-wrap">
        <table className="data-table dashboard-table">
          <thead>
            <tr>
              <th><input type="checkbox" disabled={!reviewActionsEnabled} onChange={(e) => {
                if (e.target.checked) setSelected(new Set(paginatedRows.map((r) => r.rowId)));
                else setSelected(new Set());
              }} checked={paginatedRows.length > 0 && paginatedRows.every((r) => selected.has(r.rowId))} /></th>
              <th>Row</th>
              <th>Bill Date</th>
              <th>Patient</th>
              <th>UHID / Case ID</th>
              <th>Corp. Client</th>
              <th>Company</th>
              <th>Centre</th>
              <th>Amt</th>
              <th>Match</th>
              <th>Risk</th>
              <th>Mismatch</th>
              <th>Email</th>
              <th>Correction</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {paginatedRows.length === 0 ? (
              <tr><td colSpan={15} className="empty dashboard-empty">{emptyMessage}</td></tr>
            ) : paginatedRows.map((row) => {
              const verification = getVerificationForRow(state, row.rowId);
              const d = getRowDisplayValues(state, row.rowId);
              const c = classifyRow(row, state.columnMapping, verification);
              const needsReview =
                reviewActionsEnabled &&
                (c.reviewRequired || c.mismatch || row.correctionStatus === 'pending');
              return (
                <tr key={row.rowId} className={row.reviewed ? 'reviewed' : ''}>
                  <td>
                    <input type="checkbox" disabled={!reviewActionsEnabled} checked={selected.has(row.rowId)} onChange={() => toggleSelect(row.rowId)} />
                  </td>
                  <td>{row.sourceRowNumber}</td>
                  <td>{displayOrDash(d.billDate)}</td>
                  <td>{displayOrDash(d.customer)}</td>
                  <td>{displayOrDash(d.uhid || d.billingId)}</td>
                  <td>{displayOrDash(d.corporateClient)}</td>
                  <td>{displayOrDash(d.company)}</td>
                  <td>{displayOrDash(d.centre)}</td>
                  <td>{displayOrDash(d.amount)}</td>
                  <td><span className={`status-badge status-${d.match}`}>{displayOrDash(d.match)}</span></td>
                  <td>{d.risk !== 'none' ? d.risk : '—'}</td>
                  <td>{displayOrDash(d.mismatch)}</td>
                  <td>{displayOrDash(d.email)}</td>
                  <td>{d.correction}</td>
                  <td className="action-cell">
                    {needsReview && !row.reviewed && !row.ignored && <RowReviewButton row={row} />}
                    {reviewActionsEnabled && row.correctionStatus === 'pending' && (
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => handleApprove(row.rowId)}>Approve</button>
                    )}
                    {reviewActionsEnabled && !row.ignored ? (
                      <button type="button" className="btn btn-sm btn-outline" onClick={() => handleIgnore(row.rowId)}>Ignore</button>
                    ) : reviewActionsEnabled && row.ignored ? (
                      <button type="button" className="btn btn-sm btn-outline" onClick={() => handleUnignore(row.rowId)}>Un-ignore</button>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
