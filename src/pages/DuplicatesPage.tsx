import { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { SetupBanner } from '../components/layout/SetupBanner';
import { canStartReview } from '../context/appReducer';
import { findDuplicateGroups } from '../utils/matching';
import { getRowFieldValue, getUhidOrCaseId } from '../utils/matching';
import { requireReviewer } from '../utils/validation';

export function DuplicatesPage() {
  const { state, dispatch } = useApp();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const duplicateGroups = useMemo(() => {
    const fromBilling = findDuplicateGroups(state.workingRows, state.columnMapping);
    const groups = [...fromBilling.values()];

    const fromVerification =
      state.verificationResults?.records.filter((r) => r.status === 'duplicate') ?? [];
    for (const rec of fromVerification) {
      const rowId = rec.matchedBillingRowId;
      if (rowId && !groups.some((g) => g.rowIds.includes(rowId))) {
        groups.push({
          key: `verify-dup-${rec.recordId}`,
          reason: 'Verification duplicate flag',
          label: `Verification duplicate: ${rec.patientName ?? rec.uhid ?? rec.recordId}`,
          rowIds: [rowId],
        });
      }
    }

    return groups;
  }, [state]);

  const handleAction = (
    action: 'MARK_DUPLICATE' | 'KEEP_DUPLICATE' | 'SET_MASTER_RECORD',
    rowId: string,
    groupId: string
  ) => {
    const err = requireReviewer(state.reviewer);
    if (err) { setError(err); return; }
    setError(null);
    dispatch({ type: action, payload: { rowId, groupId, note } });
  };

  if (!canStartReview(state) && state.workingRows.length === 0) {
    return (
      <div className="page duplicates-page">
        <h2 className="page-title">3 · Duplicates</h2>
        <SetupBanner state={state} />
        <p className="empty-state">पहले Excel upload + mapping confirm करें</p>
      </div>
    );
  }

  return (
    <div className="page duplicates-page">
      <h2 className="page-title">3 · Duplicates</h2>
      <SetupBanner state={state} onStartReview={() => dispatch({ type: 'START_REVIEW' })} />
      <p className="muted">
        Groups detected by billing ID, proposal/case/lead ID, reference, email, or mobile.
        Same-UHID family records are NOT grouped by UHID alone. No rows are automatically deleted.
      </p>

      {error && <p className="error-msg">{error}</p>}

      <label className="field-label">
        Note for actions:
        <input type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional note" />
      </label>

      {duplicateGroups.length === 0 ? (
        <p className="empty-state">No duplicate groups detected.</p>
      ) : (
        duplicateGroups.map((group) => (
          <div key={group.key} className="duplicate-group card">
            <h3>{group.label}</h3>
            <p className="group-meta"><strong>{group.reason}</strong> · {group.rowIds.length} records</p>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Row #</th>
                  <th>ID</th>
                  <th>Patient</th>
                  <th>UHID / Case</th>
                  <th>Mobile</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {group.rowIds.map((rowId) => {
                  const row = state.workingRows.find((r) => r.rowId === rowId);
                  if (!row) return null;
                  return (
                    <tr key={rowId}>
                      <td>{row.sourceRowNumber}</td>
                      <td>{row.rowId}</td>
                      <td>{getRowFieldValue(row, state.columnMapping, 'customerName')}</td>
                      <td>{getUhidOrCaseId(row, state.columnMapping)}</td>
                      <td>{getRowFieldValue(row, state.columnMapping, 'mobile')}</td>
                      <td>{row.duplicateStatus ?? 'none'}</td>
                      <td className="action-cell">
                        <button type="button" className="btn btn-sm btn-outline" onClick={() => handleAction('KEEP_DUPLICATE', rowId, group.key)}>
                          Keep
                        </button>
                        <button type="button" className="btn btn-sm btn-secondary" onClick={() => handleAction('MARK_DUPLICATE', rowId, group.key)}>
                          Mark duplicate
                        </button>
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => handleAction('SET_MASTER_RECORD', rowId, group.key)}>
                          Select master
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))
      )}
    </div>
  );
}
