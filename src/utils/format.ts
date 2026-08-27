export function formatTimestamp(date: Date = new Date()): string {
  return date.toISOString();
}

export function formatDisplayDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export function cellToString(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  return String(value);
}

export function getBillingMonthOptions(): { label: string; value: string }[] {
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const now = new Date();
  const year = now.getFullYear();
  const options: { label: string; value: string }[] = [];

  for (let y = year - 1; y <= year + 1; y++) {
    for (const m of months) {
      options.push({ label: `${m} ${y}`, value: `${m} ${y}` });
    }
  }
  return options;
}

export function getDefaultBillingMonth(): string {
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const now = new Date();
  return `${months[now.getMonth()]} ${now.getFullYear()}`;
}

export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function formatConfidence(confidence: number): string {
  return `${Math.round(confidence * 100)}%`;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadJson(data: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  downloadBlob(blob, filename);
}
