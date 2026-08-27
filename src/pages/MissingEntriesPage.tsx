import { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { SetupBanner } from '../components/layout/SetupBanner';
import { getUnmatchedRecords } from '../services/matchingService';
import { requireReviewer } from '../utils/validation';
import type { VerificationRecord } from '../types/verification';
import { displayOrDash } from '../utils/normalize';

export function MissingEntriesPage() {
  const { state, dispatch } = useApp();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [createPreview, setCreatePreview] = useState<VerificationRecord | null>(null);
  const [noteRecord, setNoteRecord] = useState<VerificationRecord | null>(null);
  const [noteText, setNoteText] = useState('');

  const unmatchedRecords = useMemo(() => {
    if (!state.verificationResults) return [];
    return getUnmatchedRecords(
      state.verificationResults.records,
      state.unmatchedVerificationRecordIds
    );
  }, [state.verificationResults, state.unmatchedVerificationRecordIds]);

  const missingInBilling = unmatchedRecords.filter((r) => r.status === 'missing_in_billing');
  const missingInGmail = useMemo(() => {
    const linked = new Set(Object.keys(state.verificationLinks));
    return state.workingRows.filter((row) => !linked.has(row.rowId) && !row.createdDuringVerification);
  }, [state.workingRows, state.verificationLinks]);

  const handleAddToReview = (record: VerificationRecord) => {
    const err = requireReviewer(state.reviewer);
    if (err) { setError(err); return; }
    setError(null);
    dispatch({ type: 'ADD_MISSING_TO_REVIEW', payload: { record } });
  };

  const handleCreateRow = (record: VerificationRecord) => {
    const err = requireReviewer(state.reviewer);
    if (err) { setError(err); return; }
    const hasData = record.uhid || record.patientName || record.email || record.caseId || record.proposalId;
    if (!hasData) {
      setError('Insufficient data to create billing row (need UHID, patient name, or identifier).');
      return;
    }
    setCreatePreview(record);
    setError(null);
  };

  const confirmCreateRow = () => {
    if (!createPreview) return;
    dispatch({ type: 'CREATE_MANUAL_ROW', payload: { record: createPreview } });
    setCreatePreview(null);
  };

  const handleAddNote = (record: VerificationRecord) => {
    const err = requireReviewer(state.reviewer);
    if (err) { setError(err); return; }
    if (!noteText.trim()) {
      setError('Please enter a note.');
      return;
    }
    setError(null);
    dispatch({ type: 'ADD_NOTE', payload: { rowId: record.matchedBillingRowId ?? record.recordId, note: `[Missing entry] ${noteText}` } });
    setNoteRecord(null);
    setNoteText('');
  };

  const handleIgnoreRecord = (record: VerificationRecord) => {
    const err = requireReviewer(state.reviewer);
    if (err) { setError(err); return; }
    if (!reason.trim()) { setError('Please provide a reason to ignore.'); return; }
    setError(null);
    dispatch({ type: 'IGNORE_VERIFICATION_RECORD', payload: { record, reason } });
  };

  if (!state.verificationResults && state.workingRows.length === 0) {
    return (
      <div className="page missing-page">
        <h2 className="page-title">4 · Missing Entries</h2>
        <SetupBanner state={state} />
        <p className="empty-state">Verification JSON load करने पर missing entries यहाँ दिखेंगी</p>
      </div>
    );
  }

  const renderVerificationTable = (records: VerificationRecord[], title: string) => (
    <section className="missing-section card">
      <h3>{title}</h3>
      {records.length === 0 ? (
        <p className="muted">None found.</p>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>Test Date</th>
              <th>Patient</th>
              <th>Proposal/ID</th>
              <th>TPA</th>
              <th>Insurer</th>
              <th>Centre</th>
              <th>Visit</th>
              <th>Status</th>
              <th>Confidence</th>
              <th>Email</th>
              <th>Review</th>
            </tr>
          </thead>
          <tbody>
            {records.map((rec) => {
              const gv = rec.gmailValues;
              return (
                <tr key={rec.recordId}>
                  <td>{displayOrDash(String(gv.testDate ?? gv.date ?? gv.billDate ?? ''))}</td>
                  <td>{displayOrDash(rec.patientName ?? String(gv.patientName ?? gv.customerName ?? ''))}</td>
                  <td>{displayOrDash(rec.proposalId ?? rec.caseId ?? rec.uhid ?? rec.billingRowId ?? '')}</td>
                  <td>{displayOrDash(String(gv.tpa ?? ''))}</td>
                  <td>{displayOrDash(String(gv.insurer ?? ''))}</td>
                  <td>{displayOrDash(String(gv.centre ?? gv.center ?? ''))}</td>
                  <td>{displayOrDash(String(gv.visit ?? ''))}</td>
                  <td>{rec.status}</td>
                  <td>{Math.round(rec.confidence * 100)}%</td>
                  <td>{displayOrDash(rec.email ?? String(gv.email ?? ''))}</td>
                  <td className="action-cell">
                    <button type="button" className="btn btn-sm btn-outline" onClick={() => handleAddToReview(rec)}>
                      Review
                    </button>
                    {title.includes('Billing') && (
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => handleCreateRow(rec)}>
                        Create billing row
                      </button>
                    )}
                    <button type="button" className="btn btn-sm btn-outline" onClick={() => { setNoteRecord(rec); setNoteText(''); }}>
                      Add note
                    </button>
                    <button type="button" className="btn btn-sm btn-secondary" onClick={() => handleIgnoreRecord(rec)}>
                      Ignore
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );

  return (
    <div className="page missing-page">
      <h2 className="page-title">4 · Missing Entries</h2>
      <SetupBanner state={state} onStartReview={() => dispatch({ type: 'START_REVIEW' })} />
      <p className="muted">Verification records that could not be confidently linked to billing Excel rows.</p>

      <label className="field-label">
        Reason / Note:
        <input type="text" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Required for ignore action" />
      </label>
      {error && <p className="error-msg">{error}</p>}

      {createPreview && (
        <div className="modal-overlay" onClick={() => setCreatePreview(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Create billing row — preview</h3>
            <p className="muted">Source: Created from verification</p>
            <dl className="review-dl">
              <dt>Patient</dt><dd>{displayOrDash(createPreview.patientName)}</dd>
              <dt>UHID / Case / Proposal</dt><dd>{displayOrDash(createPreview.uhid ?? createPreview.caseId ?? createPreview.proposalId)}</dd>
              <dt>Email</dt><dd>{displayOrDash(createPreview.email)}</dd>
              <dt>Amount</dt><dd>{displayOrDash(String(createPreview.gmailValues.amount ?? ''))}</dd>
            </dl>
            <div className="modal-actions">
              <button type="button" className="btn btn-primary" onClick={confirmCreateRow}>Confirm create</button>
              <button type="button" className="btn btn-text" onClick={() => setCreatePreview(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {noteRecord && (
        <div className="modal-overlay" onClick={() => setNoteRecord(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Add note — missing entry</h3>
            <textarea value={noteText} onChange={(e) => setNoteText(e.target.value)} rows={3} />
            <div className="modal-actions">
              <button type="button" className="btn btn-primary" onClick={() => handleAddNote(noteRecord)}>Save note</button>
              <button type="button" className="btn btn-text" onClick={() => setNoteRecord(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {renderVerificationTable(missingInBilling, 'Missing in Billing')}
      <section className="missing-section card">
        <h3>Missing in Gmail (billing rows without verification match)</h3>
        {missingInGmail.length === 0 ? (
          <p className="muted">None found.</p>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Row</th>
                <th>Patient</th>
                <th>UHID / Case ID</th>
                <th>Bill Date</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {missingInGmail.map((row) => (
                <tr key={row.rowId}>
                  <td>{row.sourceRowNumber}</td>
                  <td>{displayOrDash(String(row.cells[state.columnMapping.customerName ?? ''] ?? ''))}</td>
                  <td>{row.rowId}</td>
                  <td>{displayOrDash(String(row.cells[state.columnMapping.date ?? ''] ?? ''))}</td>
                  <td>{displayOrDash(String(row.cells[state.columnMapping.amount ?? ''] ?? ''))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
