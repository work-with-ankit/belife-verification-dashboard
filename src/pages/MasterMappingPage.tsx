import { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { requireReviewer } from '../utils/validation';
import { formatDisplayDate } from '../utils/format';
import { MAPPING_FIELDS, type StandardField } from '../types/billing';
import type { MasterMapping } from '../types/audit';

export function MasterMappingPage() {
  const { state, dispatch } = useApp();
  const [field, setField] = useState('email');
  const [sourceValue, setSourceValue] = useState('');
  const [correctValue, setCorrectValue] = useState('');
  const [notes, setNotes] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [applyConfirm, setApplyConfirm] = useState<string | null>(null);

  const applyPreview = useMemo(() => {
    if (!applyConfirm) return [];
    const rule = state.masterMappings.find((m) => m.id === applyConfirm);
    if (!rule) return [];
    const col = state.columnMapping[rule.field as StandardField];
    if (!col) return [];

    return state.workingRows
      .filter((row) => !row.reviewed && String(row.cells[col] ?? '') === rule.sourceValue)
      .slice(0, 20)
      .map((row) => ({
        rowId: row.rowId,
        rowNumber: row.sourceRowNumber,
        field: rule.field,
        oldValue: String(row.cells[col] ?? ''),
        newValue: rule.correctValue,
      }));
  }, [applyConfirm, state.masterMappings, state.workingRows, state.columnMapping]);

  const applyPreviewTotal = useMemo(() => {
    if (!applyConfirm) return 0;
    const rule = state.masterMappings.find((m) => m.id === applyConfirm);
    if (!rule) return 0;
    const col = state.columnMapping[rule.field as StandardField];
    if (!col) return 0;
    return state.workingRows.filter(
      (row) => !row.reviewed && String(row.cells[col] ?? '') === rule.sourceValue
    ).length;
  }, [applyConfirm, state.masterMappings, state.workingRows, state.columnMapping]);

  const handleAdd = () => {
    const err = requireReviewer(state.reviewer);
    if (err) { setError(err); return; }
    if (!sourceValue.trim() || !correctValue.trim()) {
      setError('Source and correct values are required.');
      return;
    }
    setError(null);

    if (editId) {
      const existing = state.masterMappings.find((m) => m.id === editId);
      if (existing) {
        dispatch({
          type: 'UPDATE_MASTER_MAPPING',
          payload: { ...existing, field, sourceValue, correctValue, notes },
        });
      }
      setEditId(null);
    } else {
      dispatch({
        type: 'ADD_MASTER_MAPPING',
        payload: { field, sourceValue, correctValue, notes, createdBy: state.reviewer },
      });
    }

    setSourceValue('');
    setCorrectValue('');
    setNotes('');
  };

  const handleEdit = (mapping: MasterMapping) => {
    setEditId(mapping.id);
    setField(mapping.field);
    setSourceValue(mapping.sourceValue);
    setCorrectValue(mapping.correctValue);
    setNotes(mapping.notes);
  };

  const handleDelete = (id: string) => {
    if (window.confirm('Delete this mapping?')) {
      dispatch({ type: 'DELETE_MASTER_MAPPING', payload: id });
    }
  };

  const handleApply = (mappingId: string) => {
    const err = requireReviewer(state.reviewer);
    if (err) { setError(err); return; }
    setApplyConfirm(mappingId);
  };

  const confirmApply = () => {
    if (!applyConfirm) return;
    dispatch({ type: 'APPLY_MASTER_MAPPING', payload: { mappingId: applyConfirm } });
    setApplyConfirm(null);
    setError(null);
  };

  return (
    <div className="page master-mapping-page">
      <h2 className="page-title">Master Mapping</h2>
      <p className="muted">
        Reusable correction rules (Alias → Standard Name). Bulk apply creates pending corrections only — never overwrites approved data.
      </p>

      <div className="card form-card">
        <h3>{editId ? 'Edit Mapping' : 'Add Mapping'}</h3>
        <div className="form-row">
          <label>
            Field:
            <select value={field} onChange={(e) => setField(e.target.value)}>
              {MAPPING_FIELDS.map((f) => (
                <option key={f.key} value={f.key}>{f.label}</option>
              ))}
            </select>
          </label>
          <label>
            Source Value:
            <input type="text" value={sourceValue} onChange={(e) => setSourceValue(e.target.value)} />
          </label>
          <label>
            Correct Value:
            <input type="text" value={correctValue} onChange={(e) => setCorrectValue(e.target.value)} />
          </label>
          <label>
            Notes:
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
        </div>
        {error && <p className="error-msg">{error}</p>}
        <button type="button" className="btn btn-primary" onClick={handleAdd}>
          {editId ? 'Update Mapping' : 'Add Mapping'}
        </button>
        {editId && (
          <button type="button" className="btn btn-text" onClick={() => setEditId(null)}>
            Cancel edit
          </button>
        )}
      </div>

      {applyConfirm && (
        <div className="confirm-bar card">
          <h4>Confirm bulk mapping apply</h4>
          <p>{applyPreviewTotal} unreviewed row(s) will receive <strong>pending</strong> corrections.</p>
          {applyPreview.length > 0 ? (
            <table className="data-table compact">
              <thead>
                <tr>
                  <th>Row</th>
                  <th>Field</th>
                  <th>Old value</th>
                  <th>Proposed value</th>
                </tr>
              </thead>
              <tbody>
                {applyPreview.map((p) => (
                  <tr key={p.rowId}>
                    <td>{p.rowNumber}</td>
                    <td>{p.field}</td>
                    <td>{p.oldValue}</td>
                    <td>{p.newValue}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="muted">No matching unreviewed rows found.</p>
          )}
          {applyPreviewTotal > applyPreview.length && (
            <p className="muted">Showing first {applyPreview.length} of {applyPreviewTotal} affected rows.</p>
          )}
          <div className="modal-actions">
            <button type="button" className="btn btn-primary" onClick={confirmApply} disabled={applyPreviewTotal === 0}>
              Confirm Apply
            </button>
            <button type="button" className="btn btn-text" onClick={() => setApplyConfirm(null)}>Cancel</button>
          </div>
        </div>
      )}

      <table className="data-table">
        <thead>
          <tr>
            <th>Field</th>
            <th>Source Value</th>
            <th>Correct Value</th>
            <th>Notes</th>
            <th>Created By</th>
            <th>Date</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {state.masterMappings.length === 0 ? (
            <tr><td colSpan={7} className="empty">No master mappings yet.</td></tr>
          ) : state.masterMappings.map((m) => (
            <tr key={m.id}>
              <td>{m.field}</td>
              <td>{m.sourceValue}</td>
              <td>{m.correctValue}</td>
              <td>{m.notes}</td>
              <td>{m.createdBy}</td>
              <td>{formatDisplayDate(m.createdAt)}</td>
              <td className="action-cell">
                <button type="button" className="btn btn-sm btn-outline" onClick={() => handleEdit(m)}>Edit</button>
                <button type="button" className="btn btn-sm btn-secondary" onClick={() => handleDelete(m.id)}>Delete</button>
                <button type="button" className="btn btn-sm btn-primary" onClick={() => handleApply(m.id)}>Apply to pending</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
