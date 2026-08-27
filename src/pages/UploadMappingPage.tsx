import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { FileDropZone } from '../components/upload/FileDropZone';
import { parseBillingFile } from '../services/excelService';
import { parseVerificationJsonFile } from '../services/jsonService';
import { downloadVerificationTemplate } from '../services/jsonService';
import { suggestFieldMapping } from '../utils/matching';
import { validateColumnMapping } from '../utils/validation';
import { MAPPING_FIELDS, type StandardField } from '../types/billing';
import { getBillingMonthOptions } from '../utils/format';

export function UploadMappingPage() {
  const { state, dispatch } = useApp();
  const navigate = useNavigate();
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [jsonWarnings, setJsonWarnings] = useState<string[]>([]);
  const [jsonFileName, setJsonFileName] = useState<string | null>(null);
  const [mappingError, setMappingError] = useState<string | null>(null);
  const [mappingWarnings, setMappingWarnings] = useState<string[]>([]);
  const [localMapping, setLocalMapping] = useState(state.columnMapping);

  useEffect(() => {
    if (state.billingFile && Object.keys(state.columnMapping).length === 0) {
      const suggested = suggestFieldMapping(state.billingFile.headers);
      setLocalMapping(suggested);
      dispatch({ type: 'SET_COLUMN_MAPPING', payload: suggested });
    } else {
      setLocalMapping(state.columnMapping);
    }
  }, [state.billingFile, state.columnMapping, dispatch]);

  const handleBillingUpload = async (file: File) => {
    setUploadError(null);
    try {
      const parsed = await parseBillingFile(file);
      const suggested = suggestFieldMapping(parsed.billingFile.headers);
      dispatch({ type: 'LOAD_BILLING', payload: parsed });
      dispatch({ type: 'SET_COLUMN_MAPPING', payload: suggested });
      setLocalMapping(suggested);
      setJsonFileName(null);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to parse billing file.');
    }
  };

  const handleJsonUpload = async (file: File) => {
    setJsonError(null);
    setJsonWarnings([]);
    try {
      const { file: data, warnings } = await parseVerificationJsonFile(file, state.workingRows.length || undefined);
      dispatch({ type: 'LOAD_VERIFICATION', payload: data });
      setJsonFileName(file.name);
      setJsonWarnings(warnings);
    } catch (err) {
      setJsonError(err instanceof Error ? err.message : 'Failed to parse verification JSON.');
      setJsonFileName(null);
    }
  };

  const handleMappingChange = (field: StandardField, column: string) => {
    const updated = { ...localMapping, [field]: column || undefined };
    if (!column) delete updated[field];
    setLocalMapping(updated);
    dispatch({ type: 'SET_COLUMN_MAPPING', payload: updated });
    setMappingWarnings([]);
    setMappingError(null);
  };

  const handleConfirmMapping = () => {
    const result = validateColumnMapping(localMapping);
    if (result.error) {
      setMappingError(result.error);
      setMappingWarnings(result.warnings);
      return;
    }
    setMappingError(null);
    setMappingWarnings(result.warnings);
    dispatch({ type: 'CONFIRM_MAPPING' });
  };

  const canStartReview =
    state.billingFile &&
    state.mappingConfirmed &&
    state.verificationResults &&
    state.workingRows.length > 0;

  const handleStartReview = () => {
    dispatch({ type: 'START_REVIEW' });
    navigate('/dashboard');
  };

  const monthOptions = getBillingMonthOptions();
  const jsonCanUpload = Boolean(state.billingFile);

  return (
    <div className="page upload-page">
      <h2 className="page-title">Upload &amp; Mapping</h2>

      <section className="workflow-step">
        <h3 className="step-heading">Step A — Billing Excel / CSV</h3>
        <FileDropZone
          accept=".xlsx,.xls,.csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          label="Drag & drop billing file here, or click to select"
          hint="Supported: .xlsx, .xls, .csv — Email column is NOT required"
          buttonLabel="Browse Excel / CSV"
          onFile={handleBillingUpload}
          fileName={state.billingFile?.fileName}
        />
        {uploadError && <p className="error-msg">{uploadError}</p>}
        {state.billingFile && (
          <p className="success-msg">
            Loaded {state.workingRows.length} rows from {state.billingFile.fileName}
          </p>
        )}

        <label className="field-label inline">
          Billing Month:
          <select
            value={state.billingMonth}
            onChange={(e) => dispatch({ type: 'SET_BILLING_MONTH', payload: e.target.value })}
          >
            {monthOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </label>
      </section>

      <section className="workflow-step">
        <h3 className="step-heading">Step B — Column Mapping</h3>
        {!state.billingFile ? (
          <p className="muted">Upload a billing file first to configure column mapping.</p>
        ) : (
          <>
            <p className="instruction">
              Required: Patient/Customer Name + at least one identifier (UHID, Case ID, Proposal ID, Lead ID, Mobile, or Reference).
              Email is optional in Excel — it can come from verification JSON.
            </p>
            <table className="data-table mapping-table">
              <thead>
                <tr>
                  <th>Standard Field</th>
                  <th>Original Column</th>
                </tr>
              </thead>
              <tbody>
                {MAPPING_FIELDS.map(({ key, label }) => (
                  <tr key={key}>
                    <td>{label}</td>
                    <td>
                      <select
                        value={localMapping[key] ?? ''}
                        onChange={(e) => handleMappingChange(key, e.target.value)}
                      >
                        <option value="">— Not mapped —</option>
                        {state.billingFile!.headers.map((h) => (
                          <option key={h} value={h}>{h}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {mappingError && <p className="error-msg">{mappingError}</p>}
            {mappingWarnings.map((w) => (
              <p key={w} className="warning-msg">{w}</p>
            ))}
            {state.mappingConfirmed && (
              <p className="success-msg">✓ Mapping confirmed</p>
            )}
            <button type="button" className="btn btn-primary" onClick={handleConfirmMapping}>
              Confirm Mapping
            </button>
          </>
        )}
      </section>

      <section className="workflow-step">
        <h3 className="step-heading">Step C — Gmail Verification Results JSON</h3>
        <p className="instruction">
          यह file Gmail verification session / Apps Script से मिलती है। इसमें per-row email matches,
          mismatches और missing entries होते हैं। Supports <code>records</code>, <code>results</code>, or root array format.
        </p>
        {!jsonCanUpload && (
          <p className="warning-msg">Step A: पहले billing Excel upload करें, फिर verification JSON upload होगा।</p>
        )}
        <FileDropZone
          accept=".json,application/json,text/json"
          label="Drag & drop verification_results.json here"
          hint="Apps Script export supported — .json file from Gmail verification"
          disabledHint="पहले Step A में billing Excel upload करें"
          buttonLabel="Browse verification JSON"
          onFile={handleJsonUpload}
          fileName={jsonFileName ?? (state.verificationResults ? 'verification loaded' : undefined)}
          disabled={!jsonCanUpload}
        />
        {jsonError && <p className="error-msg">{jsonError}</p>}
        {jsonWarnings.map((w) => (
          <p key={w} className="warning-msg">{w}</p>
        ))}
        {state.verificationResults && (
          <p className="success-msg">
            ✓ Loaded {state.verificationResults.records.length} verification records
            {jsonFileName ? ` from ${jsonFileName}` : ''}
          </p>
        )}
        <button type="button" className="btn btn-outline" onClick={downloadVerificationTemplate}>
          JSON format/template download
        </button>
      </section>

      <section className="workflow-step">
        <h3 className="step-heading">Step D — Start Review</h3>
        <ul className="checklist">
          <li className={state.billingFile ? 'done' : ''}>
            {state.billingFile ? '✓' : '○'} Billing file loaded
          </li>
          <li className={state.mappingConfirmed ? 'done' : ''}>
            {state.mappingConfirmed ? '✓' : '○'} Mapping confirmed
          </li>
          <li className={state.verificationResults ? 'done' : ''}>
            {state.verificationResults ? '✓' : '○'} Verification JSON loaded
          </li>
        </ul>
        {!canStartReview && state.verificationResults && !state.mappingConfirmed && (
          <p className="warning-msg">Verification JSON loaded — अब Step B में Confirm Mapping करें, फिर Review शुरू करें।</p>
        )}
        <button
          type="button"
          className="btn btn-primary btn-lg"
          disabled={!canStartReview}
          onClick={handleStartReview}
        >
          Review शुरू करें
        </button>
      </section>
    </div>
  );
}
