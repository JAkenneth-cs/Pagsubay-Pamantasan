# DocTrack Lightweight Backend (Render Free Tier)

This standalone Node.js + Express service keeps DocTrack 100% on Firebase's free Spark plan by handling outbound Gmail SMTP notifications and Gemini fraud/anomaly checks outside Firebase Cloud Functions.

## Endpoints
- `GET /health` — Service & configuration health check
- `POST /send-status-email` — Sends plain-language status update emails via Gmail SMTP
- `POST /analyze-request-fraud` — Silently evaluates new requests with Gemini and writes registrar-only risk flags to Firestore `fraudAssessments/{requestId}`

## Deploy for Free on Render.com
1. Push this repository to GitHub.
2. In the [Render Dashboard](https://dashboard.render.com/), click **New +** -> **Web Service** and connect your repository.
3. Configure:
   - **Root Directory:** `email-backend`
   - **Runtime:** `Node`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** `Free`
4. Under **Environment -> Environment Variables**, add:
   - `GMAIL_USER`: Your Gmail address (e.g. `registrar.notifications@gmail.com`)
   - `GMAIL_APP_PASSWORD`: A 16-character [Google App Password](https://myaccount.google.com/apppasswords) (requires 2-Step Verification enabled on the Gmail account; do not use your main Gmail password)
   - `GEMINI_API_KEY` *(for Part 3 AI fraud detection)*: Your Gemini API key from Google AI Studio
   - `FIREBASE_SERVICE_ACCOUNT_JSON` *(for Part 3 Firestore reads/writes)*: Single-line JSON from Firebase Console -> Project Settings -> Service accounts -> Generate new private key
5. Click **Create Web Service**. Once deployed, copy the Render URL (e.g. `https://doctrack-backend.onrender.com`) and set it in the root `.env`:
   ```env
   VITE_BACKEND_URL=https://doctrack-backend.onrender.com
   ```
6. Rebuild and redeploy Firebase Hosting:
   ```powershell
   npm run build
   npx -y firebase-tools@latest deploy --only hosting --project doctrack-team2-2026
   ```
