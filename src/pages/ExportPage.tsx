import { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { exportCleanBilling, exportAuditFile, exportReviewSummary, buildExportPreflight } from '../services/exportService';
import { saveSession, loadSessionFile } from '../services/sessionService';
import { FileDropZone } from '../components/upload/FileDropZone';

export function ExportPage() {
  const { state, dispatch, stats } = useApp();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [includePending, setIncludePending] = useState(false);
  const [excludeIgnored, setExcludeIgnored] = useState(false);

  const preflight = useMemo(
    () => buildExportPreflight(state, stats, { includePending, excludeIgnored }),
    [state, stats, includePending, excludeIgnored]
  );

  const handleExportClean = () => {
    try {
      exportCleanBilling(state, { includePending, excludeIgnored });
      setSuccess('Clean billing file downloaded.');
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const handleExportAudit = () => {
    try {
      exportAuditFile(state);
      setSuccess('Audit file downloaded.');
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const handleExportSummary = () => {
    try {
      exportReviewSummary(state, stats);
      setSuccess('Review summary downloaded.');
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const handleSaveSession = () => {
    try {
      saveSession(state);
      dispatch({ type: 'SESSION_SAVED' });
      setSuccess('Session saved.');
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    }
  };

  const handleLoadSession = async (file: File) => {
    setError(null);
    try {
      const session = await loadSessionFile(file);
      dispatch({ type: 'RESTORE_SESSION', payload: session });
      setSuccess('Session restored successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load session.');
    }
  };

  return (
    <div className="page export-page">
      <h2 className="page-title">Export</h2>

      {error && <p className="error-msg">{error}</p>}
      {success && <p className="success-msg">{success}</p>}

      <section className="export-section card">
        <h3>A. Clean Billing File</h3>
        <p className="muted">
          Preserves exact original column structure and order. By default only approved corrections are applied.
        </p>

        <div className="preflight-summary">
          <h4>Export preflight</h4>
          <ul>
            <li>Total billing rows: <strong>{preflight.totalBillingRows}</strong></li>
            <li>Approved corrections: <strong>{preflight.approvedCorrections}</strong></li>
            <li>Pending corrections: <strong>{preflight.pendingCorrections}</strong></li>
            <li>High-risk unresolved: <strong>{preflight.highRiskUnresolved}</strong></li>
            <li>Manual-review unresolved: <strong>{preflight.manualReviewUnresolved}</strong></li>
            <li>SELF rows: <strong>{preflight.selfRows}</strong></li>
            <li>Ignored rows: <strong>{preflight.ignoredRows}</strong></li>
            <li>Rows to be exported: <strong>{preflight.rowsToExport}</strong></li>
            <li>Rows excluded: <strong>{preflight.rowsExcluded}</strong></li>
          </ul>
          {preflight.highRiskUnresolved > 0 && (
            <p className="warning-msg">Warning: {preflight.highRiskUnresolved} high-risk row(s) remain unresolved.</p>
          )}
        </div>

        <label className="checkbox-label">
          <input type="checkbox" checked={includePending} onChange={(e) => setIncludePending(e.target.checked)} />
          Include pending (unapproved) corrections
        </label>
        <label className="checkbox-label">
          <input type="checkbox" checked={excludeIgnored} onChange={(e) => setExcludeIgnored(e.target.checked)} />
          Exclude SELF / ignored rows
        </label>
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleExportClean}
          disabled={!state.billingFile}
        >
          Download Billing_Clean_{state.billingMonth.replace(/\s+/g, '_')}.xlsx
        </button>
      </section>

      <section className="export-section card">
        <h3>B. Detailed Audit File</h3>
        <p className="muted">
          Row, identifiers, verification status, original/corrected values, confidence, reviewer, remarks.
        </p>
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleExportAudit}
          disabled={state.auditLog.length === 0}
        >
          Download Billing_Audit_{state.billingMonth.replace(/\s+/g, '_')}.xlsx
        </button>
      </section>

      <section className="export-section card">
        <h3>C. Review Summary</h3>
        <p className="muted">JSON report with match, mismatch, correction, and approval counts.</p>
        <button type="button" className="btn btn-primary" onClick={handleExportSummary}>
          Download Review Summary JSON
        </button>
      </section>

      <section className="export-section card session-section">
        <h3>Save / Load Session</h3>
        <p className="muted">
          Saves billing rows, mappings, verification links, corrections, approvals, audit log, and reviewer.
          {state.sessionDirty && ' · You have unsaved changes.'}
        </p>
        <div className="session-actions">
          <button type="button" className="btn btn-primary btn-lg" onClick={handleSaveSession}>
            Save Session
          </button>
          <div className="load-session">
            <FileDropZone
              accept=".json"
              label="पिछला Session Load करें (.json)"
              onFile={handleLoadSession}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
