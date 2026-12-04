import express from 'express';
import cors from 'cors';
import nodemailer from 'nodemailer';
import admin from 'firebase-admin';
import { GoogleGenAI } from '@google/genai';

const app = express();
const PORT = process.env.PORT || 8787;

const ALLOWED_ORIGINS = [
  'https://pagsubay-pamantasan.web.app',
  'https://pagsubay-pamantasan-registrar.web.app',
  'https://doctrack-team2-2026.web.app',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
];

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || ALLOWED_ORIGINS.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Origin not allowed by CORS'));
    },
  })
);
app.use(express.json({ limit: '100kb' }));

// Initialize Firebase Admin lazily if service account JSON is provided
let firestoreDb = null;
if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
  try {
    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
    firestoreDb = admin.firestore();
  } catch (err) {
    console.error('Failed to initialize Firebase Admin SDK:', err.message);
  }
}

// Nodemailer Gmail SMTP transporter
function createMailTransporter() {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) {
    return null;
  }
  return nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass },
  });
}

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    emailConfigured: Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    firestoreAdminConfigured: Boolean(firestoreDb),
  });
});

/**
 * PART 2: POST /send-status-email
 * Body: { studentEmail, studentName, documentType, newStatus }
 */
app.post('/send-status-email', async (req, res) => {
  const { studentEmail, studentName, documentType, newStatus } = req.body ?? {};

  if (
    typeof studentEmail !== 'string' ||
    !studentEmail.includes('@') ||
    typeof studentName !== 'string' ||
    typeof documentType !== 'string' ||
    typeof newStatus !== 'string'
  ) {
    return res.status(400).json({ error: 'Missing or invalid email payload fields.' });
  }

  const transporter = createMailTransporter();
  if (!transporter) {
    return res.status(503).json({
      error: 'Email service is not configured (GMAIL_USER / GMAIL_APP_PASSWORD missing).',
    });
  }

  const cleanName = studentName.trim() || 'Student';
  const cleanDoc = documentType.trim();
  const cleanStatus = newStatus.trim();

  const textBody = [
    `Hi ${cleanName},`,
    '',
    `Your ${cleanDoc} request is now: ${cleanStatus}.`,
    '',
    'Log in to DocTrack (https://pagsubay-pamantasan.web.app) to view details.',
    '',
    'Office of the University Registrar',
  ].join('\n');

  try {
    await transporter.sendMail({
      from: `"DocTrack Registrar" <${process.env.GMAIL_USER}>`,
      to: studentEmail.trim(),
      subject: `DocTrack Status Update: ${cleanDoc} — ${cleanStatus}`,
      text: textBody,
    });
    return res.json({ sent: true });
  } catch (err) {
    console.error('Failed to send status email:', err.message);
    return res.status(502).json({ error: 'Failed to deliver email via Gmail SMTP.' });
  }
});

/**
 * Rule-based fallback when GEMINI_API_KEY is not configured or Gemini fails.
 */
function computeDeterministicAssessment(context) {
  const signals = [];
  let score = 5;

  if (context.sameDocLast7Days >= 3) {
    score += 35;
    signals.push(
      `${context.sameDocLast7Days} requests for ${context.documentType} in the last 7 days`
    );
  } else if (context.sameDocLast7Days === 2) {
    score += 15;
    signals.push(`Repeat request for ${context.documentType} within 7 days`);
  }

  if (context.totalLast24Hours >= 5) {
    score += 30;
    signals.push(`${context.totalLast24Hours} total requests submitted in the last 24 hours`);
  } else if (context.totalLast24Hours >= 3) {
    score += 12;
    signals.push(`Elevated request volume (${context.totalLast24Hours} in 24 hours)`);
  }

  if (context.copies > 5) {
    score += 25;
    signals.push(`Unusually high copy count (${context.copies} copies)`);
  }

  const trimmedPurpose = context.purpose.trim().toLowerCase();
  if (
    trimmedPurpose.length < 6 ||
    ['n/a', 'na', 'none', 'test', 'personal', 'needed', 'requirement'].includes(trimmedPurpose)
  ) {
    score += 15;
    signals.push('Generic or non-specific stated purpose');
  }

  if (context.isUnusualHour) {
    score += 8;
    signals.push(`Submitted during off-hours (${context.localHourLabel})`);
  }

  score = Math.min(100, score);
  const riskLevel = score >= 60 ? 'high' : score >= 30 ? 'medium' : 'low';
  const summary =
    signals.length > 0
      ? signals.join('; ') + '.'
      : 'Normal request pattern with no anomaly signals detected.';

  return { riskLevel, score, summary, signals, source: 'rules' };
}

/**
 * PART 3: POST /analyze-request-fraud
 * Runs silently after a student submits a new request.
 * Never returns fraud details to the student client — writes directly to Firestore
 * collection `fraudAssessments/{requestId}` (readable only by registrar admins).
 */
app.post('/analyze-request-fraud', async (req, res) => {
  const { requestId, studentUid, documentType, copies, purpose, submittedAtIso } =
    req.body ?? {};

  if (
    typeof requestId !== 'string' ||
    typeof studentUid !== 'string' ||
    typeof documentType !== 'string'
  ) {
    return res.status(400).json({ error: 'Invalid request analysis payload.' });
  }

  // Respond immediately so student submission is never delayed or exposed to fraud results
  res.status(202).json({ accepted: true });

  try {
    const now = submittedAtIso ? new Date(submittedAtIso) : new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    let sameDocLast7Days = 1;
    let totalLast24Hours = 1;

    if (firestoreDb) {
      const recentSnap = await firestoreDb
        .collection('requests')
        .where('studentUid', '==', studentUid)
        .get();

      sameDocLast7Days = 0;
      totalLast24Hours = 0;

      for (const docSnap of recentSnap.docs) {
        const d = docSnap.data();
        const created =
          d.createdAt && typeof d.createdAt.toDate === 'function'
            ? d.createdAt.toDate()
            : now;

        if (created >= sevenDaysAgo && String(d.documentType ?? '') === documentType) {
          sameDocLast7Days++;
        }
        if (created >= twentyFourHoursAgo) {
          totalLast24Hours++;
        }
      }
    }

    // Compute local hour in Asia/Manila (UTC+8)
    const manilaHour = (now.getUTCHours() + 8) % 24;
    const isUnusualHour = manilaHour >= 23 || manilaHour < 5;
    const localHourLabel = `${String(manilaHour).padStart(2, '0')}:${String(
      now.getUTCMinutes()
    ).padStart(2, '0')} PHT`;

    const context = {
      documentType: String(documentType),
      copies: Number(copies ?? 1),
      purpose: String(purpose ?? ''),
      sameDocLast7Days,
      totalLast24Hours,
      submittedAtIso: now.toISOString(),
      localHourLabel,
      isUnusualHour,
    };

    let assessment = computeDeterministicAssessment(context);

    if (process.env.GEMINI_API_KEY) {
      try {
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        const prompt = [
          'Analyze this university document request for potential fraud or anomaly signals.',
          'Return ONLY a valid JSON object matching this exact schema (no markdown fences):',
          '{"riskLevel":"low"|"medium"|"high","score":0-100,"summary":"one plain sentence","signals":["short signal 1"]}',
          '',
          'Signals to weigh:',
          '- Repeat requests for the same document type within 7 days',
          '- High total request volume in the last 24 hours',
          '- Unusually high copy count (> 5 copies)',
          '- Generic, empty, or suspiciously vague purpose text',
          '- Off-hours submission (minor signal only, never high risk on its own)',
          '',
          `Context JSON:\n${JSON.stringify(context, null, 2)}`,
        ].join('\n');

        const interaction = await ai.interactions.create({
          model: 'gemini-4-hydrogen',
          system_instruction:
            'You are a strict university registrar fraud/anomaly classifier. Output ONLY raw valid JSON matching the requested schema. No prose, no markdown code fences, no exclamation points.',
          input: prompt,
          store: false,
        });

        const rawText = (interaction.output_text ?? '')
          .trim()
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/i, '')
          .replace(/\s*```$/i, '');

        const parsed = JSON.parse(rawText);
        if (
          parsed &&
          ['low', 'medium', 'high'].includes(parsed.riskLevel) &&
          typeof parsed.score === 'number' &&
          typeof parsed.summary === 'string' &&
          Array.isArray(parsed.signals)
        ) {
          assessment = {
            riskLevel: parsed.riskLevel,
            score: Math.max(0, Math.min(100, Math.round(parsed.score))),
            summary: parsed.summary.trim(),
            signals: parsed.signals.map((s) => String(s)).slice(0, 5),
            source: 'gemini',
          };
        }
      } catch (geminiErr) {
        console.warn('Gemini fraud analysis fallback to rules:', geminiErr.message);
      }
    }

    if (firestoreDb) {
      await firestoreDb.collection('fraudAssessments').doc(requestId).set({
        requestId,
        studentUid,
        riskLevel: assessment.riskLevel,
        score: assessment.score,
        summary: assessment.summary,
        signals: assessment.signals,
        source: assessment.source,
        dismissed: false,
        analyzedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    }
  } catch (err) {
    console.error('Background fraud analysis error:', err.message);
  }
});

app.listen(PORT, () => {
  console.log(`DocTrack backend listening on port ${PORT}`);
});
