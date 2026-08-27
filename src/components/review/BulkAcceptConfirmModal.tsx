interface BulkAcceptPreview {
  selectedCount: number;
  eligibleCount: number;
  fieldsToChange: number;
  excludedHighRisk: number;
  excludedAmbiguous: number;
  excludedNoGmailValue: number;
}

interface BulkAcceptConfirmModalProps {
  preview: BulkAcceptPreview;
  onConfirm: () => void;
  onCancel: () => void;
}

export function BulkAcceptConfirmModal({ preview, onConfirm, onCancel }: BulkAcceptConfirmModalProps) {
  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>Confirm bulk accept</h3>
        <p className="muted">High-risk and ambiguous rows are excluded automatically.</p>
        <ul className="bulk-preview-list">
          <li><strong>{preview.selectedCount}</strong> row(s) selected</li>
          <li><strong>{preview.eligibleCount}</strong> row(s) will receive Gmail values</li>
          <li><strong>{preview.fieldsToChange}</strong> field change(s) total</li>
          <li><strong>{preview.excludedHighRisk}</strong> excluded — high risk</li>
          <li><strong>{preview.excludedAmbiguous}</strong> excluded — ambiguous / manual review</li>
          <li><strong>{preview.excludedNoGmailValue}</strong> excluded — no actionable Gmail value</li>
        </ul>
        <div className="modal-actions">
          <button type="button" className="btn btn-primary" onClick={onConfirm} disabled={preview.eligibleCount === 0}>
            Apply corrections
          </button>
          <button type="button" className="btn btn-text" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

export type { BulkAcceptPreview };
