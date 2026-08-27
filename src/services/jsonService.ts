import { VERIFICATION_TEMPLATE } from '../types/verification';
import { parseVerificationJsonData } from './verificationJsonParser';
import { downloadJson } from '../utils/format';

export async function parseVerificationJsonFile(
  file: File,
  billingRowCount?: number
): Promise<{ file: import('../types/verification').VerificationFile; warnings: string[] }> {
  let text: string;
  try {
    text = await file.text();
  } catch {
    throw new Error('Failed to read the JSON file.');
  }

  if (!text.trim()) {
    throw new Error('The JSON file is empty.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Invalid syntax';
    throw new Error(`Invalid JSON syntax: ${msg}`);
  }

  const result = parseVerificationJsonData(parsed, billingRowCount);
  if (!result.ok) {
    throw new Error(result.error);
  }

  return { file: result.file, warnings: result.warnings };
}

export function downloadVerificationTemplate(): void {
  downloadJson(VERIFICATION_TEMPLATE, 'verification_results_template.json');
}
