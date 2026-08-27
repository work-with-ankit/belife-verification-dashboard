/** Normalize text for matching — trim and lowercase */
export function normalizeText(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  return String(value).trim().toLowerCase();
}

/** Normalize email — trim, lowercase */
export function normalizeEmail(value: string | number | null | undefined): string {
  const s = normalizeText(value);
  return s.replace(/\s+/g, '');
}

/** Normalize mobile — digits only, keep last 10 for Indian numbers */
export function normalizeMobile(value: string | number | null | undefined): string {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

/** Normalize ID fields — trim, lowercase, collapse internal whitespace */
export function normalizeId(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  return String(value).trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Conservative name normalization — lowercase, collapse whitespace, remove common titles */
export function normalizeName(value: string | number | null | undefined): string {
  let s = normalizeText(value).replace(/\s+/g, ' ');
  s = s.replace(/\b(mr|mrs|ms|dr|shri|smt)\b\.?\s*/g, '').trim();
  return s;
}

/** Normalize date to YYYY-MM-DD when parseable, else normalized string */
export function normalizeDate(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const str = String(value).trim();
  const parsed = Date.parse(str);
  if (!Number.isNaN(parsed)) {
    const d = new Date(parsed);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  return normalizeText(str);
}

/** Normalize amount — parse number, 2 decimal places string */
export function normalizeAmount(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const num = typeof value === 'number' ? value : parseFloat(String(value).replace(/[,₹\s]/g, ''));
  if (Number.isNaN(num)) return normalizeText(value);
  return num.toFixed(2);
}

export function isEmptyNormalized(value: string): boolean {
  return value.length === 0;
}

export function displayOrDash(value: string | undefined | null): string {
  if (!value || value.trim() === '') return '—';
  return value;
}
