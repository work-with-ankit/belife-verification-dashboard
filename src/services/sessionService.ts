import type { SessionData } from '../types/session';
import { SESSION_SCHEMA_VERSION } from '../types/session';
import type { AppState } from '../context/appReducer';
import { validateSessionData } from '../utils/validation';
import { downloadJson } from '../utils/format';

export function buildSessionFromState(state: AppState): SessionData {
  return {
    schemaVersion: SESSION_SCHEMA_VERSION,
    billingFile: state.billingFile,
    originalRows: state.originalRows,
    workingRows: state.workingRows,
    columnMapping: state.columnMapping,
    mappingConfirmed: state.mappingConfirmed,
    verificationResults: state.verificationResults,
    verificationLinks: state.verificationLinks,
    unmatchedVerificationRecordIds: state.unmatchedVerificationRecordIds,
    reviewDecisions: state.reviewDecisions,
    masterMappings: state.masterMappings,
    auditLog: state.auditLog,
    reviewer: state.reviewer,
    gmailAccount: state.gmailAccount,
    billingMonth: state.billingMonth,
    reviewStarted: state.reviewStarted,
    savedAt: new Date().toISOString(),
  };
}

export function saveSession(state: AppState): void {
  const session = buildSessionFromState(state);
  const monthSlug = state.billingMonth.replace(/\s+/g, '_');
  downloadJson(session, `BeLife_Session_${monthSlug}.json`);
}

export async function loadSessionFile(file: File): Promise<SessionData> {
  let text: string;
  try {
    text = await file.text();
  } catch {
    throw new Error('Failed to read session file.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Invalid session JSON syntax.');
  }

  const result = validateSessionData(parsed);
  if (!result.ok) {
    throw new Error(result.error);
  }

  return result.session;
}
