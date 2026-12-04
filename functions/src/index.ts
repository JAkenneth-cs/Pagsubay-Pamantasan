import * as admin from 'firebase-admin';
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import { GoogleGenAI } from '@google/genai';
import { REGISTRAR_FAQ_CONTEXT } from './faqContext';

admin.initializeApp();
const db = admin.firestore();

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');
const GEMINI_MODEL = 'gemini-4-hydrogen';

const QUEUE_BY_DOCUMENT_TYPE: Record<string, string> = {
  TOR: 'Records & Transcripts',
  COR: 'Enrollment Services',
  Diploma: 'Graduation & Credentials',
  Certification: 'General Certifications',
};

const REGISTRAR_EMAILS = new Set([
  'registrar@university.edu.ph',
  'admin@university.edu.ph',
]);

const DELAY_THRESHOLD_MS = 24 * 60 * 60 * 1000;

function isInstitutionalEmail(email: string): boolean {
  return email.toLowerCase().endsWith('@university.edu.ph');
}

function isRegistrarAuth(auth: { token?: Record<string, unknown> } | undefined): boolean {
  if (!auth) return false;
  const email = String(auth.token?.email ?? '').toLowerCase();
  const role = auth.token?.role;
  return role === 'registrar' || REGISTRAR_EMAILS.has(email);
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = GEMINI_API_KEY.value() || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new HttpsError(
      'failed-precondition',
      'GEMINI_API_KEY secret is not configured on the server.'
    );
  }
  return new GoogleGenAI({ apiKey });
}

/**
 * 1. On request creation:
 *    - Auto-assigns the request to the appropriate registrar queue based on documentType.
 *    - Writes the initial "Pending" entry to requests/{requestId}/statusHistory.
 */
export const onRequestCreated = onDocumentCreated(
  { document: 'requests/{requestId}', region: 'asia-southeast1' },
  async (event) => {
    const snap = event.data;
    if (!snap) return;

    const data = snap.data();
    const documentType = String(data.documentType ?? '');
    const assignedQueue =
      QUEUE_BY_DOCUMENT_TYPE[documentType] ?? 'General Registrar Queue';

    const updates: Record<string, unknown> = {};
    if (data.queue !== assignedQueue) {
      updates.queue = assignedQueue;
    }
    if (typeof data.delayed !== 'boolean') {
      updates.delayed = false;
    }
    if (!data.updatedAt) {
      updates.updatedAt = admin.firestore.FieldValue.serverTimestamp();
    }

    if (Object.keys(updates).length > 0) {
      await snap.ref.update(updates);
    }

    await snap.ref.collection('statusHistory').add({
      status: String(data.status ?? 'Pending'),
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
      updatedBy: 'system:onRequestCreated',
      note: `Auto-assigned to ${assignedQueue}`,
    });

    logger.info('Request initialized and routed to queue', {
      requestId: event.params.requestId,
      documentType,
      assignedQueue,
    });
  }
);

/**
 * 2. On status change:
 *    - Writes a timestamped audit entry to requests/{requestId}/statusHistory.
 *    - Deduplicates if a matching entry was already written within the last 15 seconds.
 *    - Clears delayed flag whenever status advances/changes.
 */
export const onRequestStatusChanged = onDocumentUpdated(
  { document: 'requests/{requestId}', region: 'asia-southeast1' },
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (!before || !after) return;

    const prevStatus = String(before.status ?? '');
    const nextStatus = String(after.status ?? '');

    if (prevStatus === nextStatus) {
      return;
    }

    const requestRef = event.data!.after.ref;

    if (after.delayed === true) {
      await requestRef.update({ delayed: false });
    }

    const recentSnap = await requestRef
      .collection('statusHistory')
      .orderBy('timestamp', 'desc')
      .limit(1)
      .get();

    if (!recentSnap.empty) {
      const latest = recentSnap.docs[0].data();
      const latestTs =
        latest.timestamp instanceof admin.firestore.Timestamp
          ? latest.timestamp.toMillis()
          : 0;
      if (latest.status === nextStatus && Date.now() - latestTs < 15_000) {
        logger.info('Skipping duplicate statusHistory entry', {
          requestId: event.params.requestId,
          nextStatus,
        });
        return;
      }
    }

    await requestRef.collection('statusHistory').add({
      status: nextStatus,
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
      updatedBy: 'system:onRequestStatusChanged',
      note: String(after.notes ?? ''),
    });

    logger.info('Logged statusHistory entry', {
      requestId: event.params.requestId,
      from: prevStatus,
      to: nextStatus,
    });
  }
);

async function runDelayedCheck(): Promise<{ scanned: number; flagged: number }> {
  const cutoff = admin.firestore.Timestamp.fromMillis(
    Date.now() - DELAY_THRESHOLD_MS
  );

  const snapshot = await db
    .collection('requests')
    .where('delayed', '==', false)
    .get();

  const batch = db.batch();
  let flagged = 0;

  for (const docSnap of snapshot.docs) {
    const data = docSnap.data();
    if (data.status === 'Released') continue;

    const lastChange: admin.firestore.Timestamp | undefined =
      data.updatedAt ?? data.createdAt;

    if (lastChange && lastChange.toMillis() <= cutoff.toMillis()) {
      batch.update(docSnap.ref, { delayed: true });
      flagged++;
    }
  }

  if (flagged > 0) {
    await batch.commit();
  }

  return { scanned: snapshot.size, flagged };
}

/**
 * 3. Scheduled hourly check:
 *    - Auto-flags any non-Released request whose status has not changed in 24+ hours.
 */
export const flagDelayedRequests = onSchedule(
  { schedule: 'every 60 minutes', region: 'asia-southeast1' },
  async () => {
    const result = await runDelayedCheck();
    logger.info('Completed scheduled delayed-request check', result);
  }
);

/**
 * Manual trigger for registrar staff (useful for demos and immediate audits).
 */
export const checkDelayedRequestsNow = onCall(
  { region: 'asia-southeast1' },
  async (request) => {
    if (!isRegistrarAuth(request.auth)) {
      throw new HttpsError(
        'permission-denied',
        'Only registrar staff can trigger a delayed-request audit.'
      );
    }
    return runDelayedCheck();
  }
);

/**
 * 4. Gemini-powered ETA Predictor (Student Portal):
 *    - Computes live pending queue count and historical average completion time for the document type.
 *    - Calls Gemini server-side to produce a single plain-language estimate sentence.
 */
export const predictDocumentEta = onCall(
  { region: 'asia-southeast1', secrets: [GEMINI_API_KEY] },
  async (request) => {
    const email = String(request.auth?.token?.email ?? '');
    if (!request.auth || !isInstitutionalEmail(email)) {
      throw new HttpsError(
        'unauthenticated',
        'Sign in with an institutional email to request an ETA estimate.'
      );
    }

    const documentType = String(request.data?.documentType ?? '').trim();
    if (!documentType || documentType.length > 120) {
      throw new HttpsError('invalid-argument', 'Invalid documentType.');
    }

    const snap = await db
      .collection('requests')
      .where('documentType', '==', documentType)
      .get();

    let pendingCount = 0;
    const completionHours: number[] = [];

    for (const docSnap of snap.docs) {
      const data = docSnap.data();
      const status = String(data.status ?? 'Pending');
      if (status === 'Pending' || status === 'Processing') {
        pendingCount++;
      } else if (status === 'Ready for Pickup' || status === 'Released') {
        const created =
          data.createdAt instanceof admin.firestore.Timestamp
            ? data.createdAt.toDate()
            : null;
        const updated =
          data.updatedAt instanceof admin.firestore.Timestamp
            ? data.updatedAt.toDate()
            : null;
        if (created && updated && updated >= created) {
          completionHours.push(
            (updated.getTime() - created.getTime()) / (1000 * 60 * 60)
          );
        }
      }
    }

    const avgCompletionHours =
      completionHours.length > 0
        ? Number(
            (
              completionHours.reduce((a, b) => a + b, 0) / completionHours.length
            ).toFixed(1)
          )
        : null;

    const ai = createGeminiClient();
    const prompt = [
      `Document type: ${documentType}`,
      `Current active queue (Pending + Processing): ${pendingCount}`,
      `Historical average completion time: ${
        avgCompletionHours !== null
          ? `${avgCompletionHours} hours (from ${completionHours.length} completed requests)`
          : 'no completed historical requests yet (standard institutional baseline: 2-3 business days for TOR/Diploma, 1-2 business days for COR/Certification)'
      }`,
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        'You are a university registrar assistant. Write exactly ONE concise, plain-language sentence estimating when a newly submitted request for this document type will be ready for pickup. Be realistic, direct, and avoid exclamation points or filler.',
      input: prompt,
      store: false,
    });

    const estimate =
      interaction.output_text?.trim() ||
      `Estimated processing for ${documentType} is 1 to 3 business days based on ${pendingCount} active requests in queue.`;

    return {
      estimate,
      pendingCount,
      avgCompletionHours,
      source: 'gemini',
    };
  }
);

/**
 * 5. Gemini-powered Weekly Insight Summary (Registrar Dashboard):
 *    - Takes aggregated analytics data and generates a 2-3 sentence operational summary.
 */
export const generateWeeklyInsightSummary = onCall(
  { region: 'asia-southeast1', secrets: [GEMINI_API_KEY] },
  async (request) => {
    if (!isRegistrarAuth(request.auth)) {
      throw new HttpsError(
        'permission-denied',
        'Only registrar staff can generate weekly insight summaries.'
      );
    }

    const summary = request.data?.summary;
    if (!summary || typeof summary !== 'object') {
      throw new HttpsError('invalid-argument', 'Analytics summary payload is required.');
    }

    const ai = createGeminiClient();
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        'You are an operations analyst for a university registrar office. Given aggregated request counts, delayed counts, and average completion times by document type, write a 2 to 3 sentence plain-language summary highlighting key volume trends and any processing bottlenecks. Be factual and direct with no exclamation points.',
      input: `Weekly Registrar Analytics JSON:\n${JSON.stringify(summary, null, 2)}`,
      store: false,
    });

    const summaryText =
      interaction.output_text?.trim() ||
      'Unable to generate an insight summary from the current dataset.';

    return {
      summaryText,
      generatedAt: new Date().toISOString(),
      source: 'gemini',
    };
  }
);

/**
 * 6. Grounded Registrar FAQ Chatbot (Student Portal):
 *    - Strictly answers ONLY from REGISTRAR_FAQ_CONTEXT.
 *    - Refuses any unrelated or out-of-scope questions.
 */
export const answerRegistrarFaq = onCall(
  { region: 'asia-southeast1', secrets: [GEMINI_API_KEY] },
  async (request) => {
    const email = String(request.auth?.token?.email ?? '');
    if (!request.auth || !isInstitutionalEmail(email)) {
      throw new HttpsError(
        'unauthenticated',
        'Sign in with an institutional email to use the Registrar FAQ assistant.'
      );
    }

    const question = String(request.data?.question ?? '').trim();
    if (!question || question.length > 400) {
      throw new HttpsError(
        'invalid-argument',
        'Question must be between 1 and 400 characters.'
      );
    }

    const ai = createGeminiClient();
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction: [
        'You are the DocTrack Registrar FAQ assistant.',
        'Answer the student question using ONLY the official FAQ context provided below.',
        'If the question is not directly answered by the FAQ context (including general knowledge, coding, homework, personal advice, or topics outside registrar documents, pickup rules, verification, and office hours), reply ONLY with: "I can only answer questions about Registrar document requirements, pickup rules, account verification, and office hours. For other inquiries, contact the Office of the University Registrar directly."',
        'Keep answers concise (1 to 3 sentences), plain-language, and without exclamation points.',
        '',
        'OFFICIAL FAQ CONTEXT:',
        REGISTRAR_FAQ_CONTEXT,
      ].join('\n'),
      input: question,
      store: false,
    });

    const answer =
      interaction.output_text?.trim() ||
      'I can only answer questions about Registrar document requirements, pickup rules, account verification, and office hours.';

    return {
      answer,
      source: 'gemini',
    };
  }
);

