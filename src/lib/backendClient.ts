const BACKEND_URL = (import.meta.env.VITE_BACKEND_URL ?? '').trim().replace(/\/+$/, '');

export interface StatusEmailPayload {
  studentEmail: string;
  studentName: string;
  documentType: string;
  newStatus: string;
}

export interface FraudAnalysisPayload {
  requestId: string;
  studentUid: string;
  documentType: string;
  copies: number;
  purpose: string;
  submittedAtIso: string;
}

/**
 * Calls the standalone Render Express backend to send a status change email.
 * Never throws; returns true if delivered, false otherwise.
 */
export async function sendStatusEmailNotification(
  payload: StatusEmailPayload
): Promise<boolean> {
  if (!BACKEND_URL || !payload.studentEmail) {
    return false;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch(`${BACKEND_URL}/send-status-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    return res.ok;
  } catch (err) {
    console.warn('Status email notification request failed:', err);
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Fires a silent background fraud/anomaly check to the backend on request creation.
 * Never blocks or surfaces anything to the student UI.
 */
export function triggerSilentFraudAnalysis(payload: FraudAnalysisPayload): void {
  if (!BACKEND_URL) return;

  fetch(`${BACKEND_URL}/analyze-request-fraud`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch(() => {
    // Silent failure by design — never disrupt student request submission
  });
}
