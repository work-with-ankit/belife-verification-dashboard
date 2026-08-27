import { useCallback, useRef, useState, type DragEvent, type ChangeEvent, type MouseEvent } from 'react';

interface FileDropZoneProps {
  accept: string;
  label: string;
  hint?: string;
  disabledHint?: string;
  onFile: (file: File) => void;
  fileName?: string;
  disabled?: boolean;
  buttonLabel?: string;
}

function isAcceptedFile(file: File, accept: string): boolean {
  const parts = accept.split(',').map((s) => s.trim().toLowerCase());
  const name = file.name.toLowerCase();
  const type = (file.type || '').toLowerCase();

  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('.')) {
      if (name.endsWith(part)) return true;
    } else if (part.includes('/')) {
      if (type === part || type.startsWith(part.replace('*', ''))) return true;
    }
  }

  // Fallback: if accept includes .json, allow any file ending in .json
  if (parts.some((p) => p === '.json') && name.endsWith('.json')) return true;
  return parts.length === 0;
}

export function FileDropZone({
  accept,
  label,
  hint,
  disabledHint,
  onFile,
  fileName,
  disabled = false,
  buttonLabel = 'Browse file',
}: FileDropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleFile = useCallback(
    (file: File | undefined) => {
      if (!file || disabled) return;
      if (!isAcceptedFile(file, accept)) {
        setLocalError(`Please choose a supported file (${accept}). Selected: ${file.name}`);
        return;
      }
      setLocalError(null);
      onFile(file);
    },
    [onFile, disabled, accept]
  );

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    if (disabled) return;
    handleFile(e.dataTransfer.files[0]);
  };

  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleFile(e.target.files?.[0]);
    e.target.value = '';
  };

  const openPicker = (e: MouseEvent) => {
    e.stopPropagation();
    if (!disabled) inputRef.current?.click();
  };

  return (
    <div
      className={`drop-zone ${dragOver ? 'drag-over' : ''} ${disabled ? 'disabled' : ''}`}
      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); if (!disabled) setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
      onClick={openPicker}
      role="button"
      tabIndex={disabled ? -1 : 0}
      onKeyDown={(e) => e.key === 'Enter' && !disabled && inputRef.current?.click()}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        onChange={onChange}
        style={{ display: 'none' }}
        disabled={disabled}
      />
      <p className="drop-label">{label}</p>
      {disabled && disabledHint ? (
        <p className="drop-hint disabled-hint">{disabledHint}</p>
      ) : (
        hint && <p className="drop-hint">{hint}</p>
      )}
      {!disabled && (
        <button type="button" className="btn btn-outline btn-sm drop-browse-btn" onClick={openPicker}>
          {buttonLabel}
        </button>
      )}
      {fileName && <p className="drop-file">📄 {fileName}</p>}
      {localError && <p className="error-msg">{localError}</p>}
    </div>
  );
}
