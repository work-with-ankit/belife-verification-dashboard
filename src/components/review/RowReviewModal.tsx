import { useState } from 'react';
import type { BillingRow } from '../../types/billing';
import type { VerificationRecord } from '../../types/verification';
import { useApp } from '../../context/AppContext';
import { getVerificationForRow, getRowDisplayValues } from '../../context/appReducer';
import { requireReviewer } from '../../utils/validation';
import { getRowFieldValue, getMismatchLabel } from '../../utils/matching';
import { displayOrDash } from '../../utils/normalize';

interface RowReviewModalProps {
  row: BillingRow;
  verification?: VerificationRecord;
  onClose: () => void;
}

function gvString(v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === '') return '—';
  return String(v);
}

export function RowReviewModal({ row, verification, onClose }: RowReviewModalProps) {
  const { state, dispatch } = useApp();
  const [note, setNote] = useState('');
  const [editValue, setEditValue] = useState('');
  const [showEdit, setShowEdit] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mapping = state.columnMapping;
  const d = getRowDisplayValues(state, row.rowId);
  const mismatchField = verification?.differences[0]?.field ?? verification?.mismatchField ?? verification?.mismatchFields?.[0] ?? 'amount';
  const billingVal = verification?.differences[0]
    ? String(verification.differences[0].billingValue ?? '')
    : getRowFieldValue(row, mapping, mismatchField as 'amount') || d.amount;
  const gmailVal = verification?.differences[0]
    ? String(verification.differences[0].gmailValue ?? '')
    : verification?.gmailValues[mismatchField] !== undefined
      ? String(verification.gmailValues[mismatchField])
      : verification?.gmailValues.amount !== undefined
        ? String(verification.gmailValues.amount)
        : '';

  const checkReviewer = (): boolean => {
    const err = requireReviewer(state.reviewer);
    if (err) { setError(err); return false; }
    setError(null);
    return true;
  };

  const handleAcceptGmail = () => {
    if (!checkReviewer()) return;
    dispatch({
      type: 'ACCEPT_GMAIL',
      payload: { rowId: row.rowId, field: mismatchField, gmailValue: gmailVal, note },
    });
    onClose();
  };

  const handleKeepExcel = () => {
    if (!checkReviewer()) return;
    dispatch({
      type: 'KEEP_EXCEL',
      payload: { rowId: row.rowId, field: mismatchField, note },
    });
    onClose();
  };

  const handleEdit = () => {
    if (!checkReviewer()) return;
    if (!editValue.trim()) { setError('Please enter a new value.'); return; }
    dispatch({
      type: 'MANUAL_EDIT',
      payload: { rowId: row.rowId, field: mismatchField, newValue: editValue, note },
    });
    onClose();
  };

  const handleNote = () => {
    if (!checkReviewer()) return;
    if (!note.trim()) { setError('Please enter a note.'); return; }
    dispatch({ type: 'ADD_NOTE', payload: { rowId: row.rowId, note } });
    onClose();
  };

  const handleMarkReviewed = () => {
    if (!checkReviewer()) return;
    dispatch({ type: 'MARK_REVIEWED', payload: { rowId: row.rowId } });
    onClose();
  };

  const handleMarkCorrect = () => {
    if (!checkReviewer()) return;
    dispatch({ type: 'MARK_CORRECT', payload: { rowId: row.rowId, note } });
    onClose();
  };

  const handleIgnore = () => {
    if (!checkReviewer()) return;
    dispatch({ type: 'IGNORE_ROW', payload: { rowId: row.rowId, reason: note || 'Ignored during review' } });
    onClose();
  };

  const handleUnignore = () => {
    if (!checkReviewer()) return;
    dispatch({ type: 'UNIGNORE_ROW', payload: { rowId: row.rowId } });
    onClose();
  };

  const resultingValue = showEdit ? editValue : gmailVal;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal-wide" onClick={(e) => e.stopPropagation()}>
        <h3>Review Row #{row.sourceRowNumber} — {row.rowId}</h3>

        <div className="review-sections">
          <section className="review-section">
            <h4>Excel data</h4>
            <dl className="review-dl">
              <dt>Row number</dt><dd>{row.sourceRowNumber}</dd>
              <dt>Bill Date</dt><dd>{displayOrDash(d.billDate)}</dd>
              <dt>Patient</dt><dd>{displayOrDash(d.customer)}</dd>
              <dt>UHID / Case ID</dt><dd>{displayOrDash(d.uhid || d.billingId)}</dd>
              <dt>Corporate Client</dt><dd>{displayOrDash(d.corporateClient)}</dd>
              <dt>Company</dt><dd>{displayOrDash(d.company)}</dd>
              <dt>Centre</dt><dd>{displayOrDash(d.centre)}</dd>
              <dt>Amount</dt><dd>{displayOrDash(d.amount)}</dd>
            </dl>
          </section>

          <section className="review-section">
            <h4>Gmail verification</h4>
            <dl className="review-dl">
              <dt>Verification status</dt><dd>{displayOrDash(verification?.originalStatus ?? verification?.status)}</dd>
              <dt>Risk</dt><dd>{displayOrDash(verification?.risk ?? row.riskLevel)}</dd>
              <dt>Confidence</dt><dd>{verification ? `${Math.round(verification.confidence * 100)}%` : '—'}</dd>
              <dt>Email patient</dt><dd>{gvString(verification?.gmailValues.patientName as string)}</dd>
              <dt>Email client</dt><dd>{gvString(verification?.gmailValues.client as string)}</dd>
              <dt>Email company</dt><dd>{gvString(verification?.gmailValues.company as string)}</dd>
              <dt>Email centre</dt><dd>{gvString(verification?.gmailValues.centre as string)}</dd>
              <dt>Email visit type</dt><dd>{gvString(verification?.gmailValues.visit as string)}</dd>
              <dt>Email test date</dt><dd>{gvString(verification?.gmailValues.testDate as string)}</dd>
              <dt>Proposal ID</dt><dd>{displayOrDash(verification?.proposalId ?? gvString(verification?.gmailValues.proposalId as string))}</dd>
              <dt>Sender</dt><dd>{gvString(verification?.gmailValues.sender as string)}</dd>
              <dt>Subject</dt><dd>{gvString(verification?.gmailValues.subject as string)}</dd>
              <dt>Email date</dt><dd>{gvString(verification?.gmailValues.emailDate as string)}</dd>
              <dt>Mismatch fields</dt><dd>{displayOrDash(verification?.mismatchFields?.join(', ') ?? getMismatchLabel(verification))}</dd>
              <dt>Mismatch detail</dt><dd>{displayOrDash(verification?.mismatchDetail)}</dd>
              <dt>Notes</dt><dd>{gvString(verification?.gmailValues.notes as string)}</dd>
              <dt>Email package</dt><dd>{gvString(verification?.gmailValues.package as string)}</dd>
              <dt>Match by</dt><dd>{displayOrDash(verification?.matchBy)}</dd>
            </dl>
          </section>
        </div>

        <div className="review-comparison">
          <div className="comparison-row">
            <span className="label">Field:</span>
            <span className="value">{mismatchField}</span>
          </div>
          <div className="comparison-row">
            <span className="label">Current Excel value:</span>
            <span className="value">{billingVal || '(empty)'}</span>
          </div>
          <div className="comparison-row">
            <span className="label">Gmail / proposed value:</span>
            <span className="value gmail">{gmailVal || '(empty)'}</span>
          </div>
          {showEdit ? (
            <div className="comparison-row">
              <span className="label">Resulting value:</span>
              <input
                type="text"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                placeholder="Enter corrected value"
              />
            </div>
          ) : (
            <div className="comparison-row">
              <span className="label">Resulting value (if Accept Gmail):</span>
              <span className="value">{resultingValue || '(empty)'}</span>
            </div>
          )}
        </div>

        <label className="field-label">
          Note (optional):
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        </label>

        {error && <p className="error-msg">{error}</p>}

        <div className="modal-actions">
          <button type="button" className="btn btn-primary" onClick={handleAcceptGmail}>Accept Gmail Value</button>
          <button type="button" className="btn btn-secondary" onClick={handleKeepExcel}>Keep Excel Value</button>
          {!showEdit ? (
            <button type="button" className="btn btn-secondary" onClick={() => { setShowEdit(true); setEditValue(gmailVal || billingVal); }}>
              Manual Edit
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={handleEdit}>Save Edit</button>
          )}
          <button type="button" className="btn btn-outline" onClick={handleMarkCorrect}>Mark Correct</button>
          <button type="button" className="btn btn-outline" onClick={handleNote}>Add Note</button>
          {!row.ignored ? (
            <button type="button" className="btn btn-outline" onClick={handleIgnore}>Ignore</button>
          ) : (
            <button type="button" className="btn btn-outline" onClick={handleUnignore}>Un-ignore</button>
          )}
          <button type="button" className="btn btn-outline" onClick={handleMarkReviewed}>Mark Reviewed</button>
          <button type="button" className="btn btn-text" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

interface RowReviewButtonProps {
  row: BillingRow;
}

export function RowReviewButton({ row }: RowReviewButtonProps) {
  const { state } = useApp();
  const [open, setOpen] = useState(false);
  const verification = getVerificationForRow(state, row.rowId);

  return (
    <>
      <button type="button" className="btn btn-sm btn-primary" onClick={() => setOpen(true)}>
        Review
      </button>
      {open && (
        <RowReviewModal
          row={row}
          verification={verification}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
