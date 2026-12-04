# DocTrack (Pagsubay-Pamantasan)

A responsive, multi-tenant academic document request and registrar tracking web application built with **React, TypeScript, Vite, Tailwind CSS, and Firebase**, complemented by a lightweight **Node.js + Express** microservice for free-tier email notifications and **Google Gemini** AI capabilities.

---

## Live Deployments
- **Student Web App:** https://pagsubay-pamantasan.web.app
- **Registrar Admin Web App:** https://pagsubay-pamantasan-registrar.web.app
- **Institution Onboarding (`/onboard`):** https://pagsubay-pamantasan.web.app/onboard
- **Seeded Demo Institutions (Multi-Tenant Isolation):**
  - USP Cebu: `/usp-cebu/login` & `/usp-cebu/admin`
  - Del Norte College: `/del-norte-college/login` & `/del-norte-college/admin`

---

## Core Features
- **Separate Student & Registrar Portals:** Independent Firebase Multi-Site Hosting deployments sharing a unified Firestore backend with strict role-based security rules.
- **Multi-Tenant Institution Layer:** Path-based institution routing (`/[institutionSlug]/login`, `/dashboard`, `/admin`), dynamic branding (`primaryColor`, `logoUrl`, `documentTypes`), and a public `/onboard` flow.
- **Anti-Fraud Student Verification:** CSV roster import + automated cross-checking (`Matches`, `Details differ`, `Not found in roster`) with one-click *Add to Roster & Verify* or *Manual Verify*.
- **Structured Multi-Document Request Form:**
  - Section 1: Auto-filled student profile + editable contact number
  - Section 2: Multiple standard or custom-typed documents, copy count (`1–10`), purpose, optional needed-by date, and in-person / authorized representative pickup fields
  - Section 3: Supporting document uploads (`.jpg`, `.png`, `.pdf`, max 5MB, up to 3 files) via Firebase Storage with progress bar and previews
- **Live Sliding 4-Stage Progress Bar:** Real-time Firestore `onSnapshot` stepper (*Pending → Processing → Ready for Pickup → Released*) that slides side-to-side across active requests and auto-hides once all requests are released.
- **Lacking Documents Workflow:** Registrars flag missing requirements (e.g., Form 137, PSA Birth Certificate, Clearance); students upload and track them directly in the **Lacking** tab.
- **Real-Time Analytics & Automation:** Live request volume and turnaround time charts computed from `statusHistory`, 24h+ delay flagging, and Gmail SMTP status update notifications via a free Render Express backend.
- **AI Capabilities (Google Gemini — Server-Side):** ETA turnaround predictor, Weekly Insight Summary for registrars, grounded Registrar FAQ assistant, and silent fraud/anomaly detection surfaced only on the Registrar dashboard.

---

## Project Structure
```text
├── src/                    # React + TypeScript + Tailwind frontend (Student & Registrar builds)
│   ├── components/         # UI views (StudentPortal, DocumentRequestForm, Registrar views, Onboarding)
│   ├── context/            # AuthContext & InstitutionContext (dynamic multi-tenant theming)
│   ├── data/               # Sample roster CSV/seed data, seeded institutions, Registrar FAQ
│   └── lib/                # Firebase SDK, router, real-time analytics, AI & backend clients
├── email-backend/          # Standalone Node.js + Express backend (Render free tier: Gmail SMTP + Gemini fraud check)
├── functions/              # Firebase Cloud Functions v2 (queue routing, statusHistory, 24h delay check, Gemini endpoints)
├── firestore.rules         # Cloud Firestore Security Rules (RBAC, schema validation, PII & fraud isolation)
├── firestore.indexes.json  # Composite Firestore indexes
└── firebase.json           # Multi-site Hosting, Auth, Firestore, and Functions configuration
```

---

## Local Development & Deployment

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and fill in your Firebase Web SDK values and optional Render backend URL:
```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_USE_EMULATORS=false
VITE_BACKEND_URL=https://your-render-service.onrender.com
```

### 3. Run Locally
```bash
npm run dev:student     # Student Portal on http://localhost:5173
npm run dev:registrar   # Registrar Admin on http://localhost:5174
```

### 4. Build & Deploy to Firebase Hosting
```bash
npm run build
npx -y firebase-tools@latest deploy --only "firestore:rules,hosting"
```

### 5. Deploy Free-Tier Email & Fraud Backend (Render.com)
See [`email-backend/README.md`](./email-backend/README.md) for configuring `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `GEMINI_API_KEY`, and `FIREBASE_SERVICE_ACCOUNT_JSON` on Render's free tier.

---

## Acknowledgement of Resources

### AI Tools & APIs
- **Google Gemini API (`@google/genai`, `gemini-4-hydrogen`):** Server-side ETA turnaround prediction, Weekly Insight Summary generation, grounded Registrar FAQ responses, and silent request fraud/anomaly scoring.
- **Antigravity (Google DeepMind Agentic AI Assistant):** Used for architecture scaffolding, iterative UI refinement, Firestore security rule authoring, and deployment automation.

### Frameworks & Core Libraries
- **React 19** (`react`, `react-dom`) — Component-based UI framework
- **TypeScript 5.8** (`typescript`) — Static type safety across frontend and backend
- **Vite 6** (`vite`, `@vitejs/plugin-react`) — Frontend build tool and multi-mode bundler (`student` / `registrar`)
- **Tailwind CSS v4** (`tailwindcss`, `@tailwindcss/vite`) — Utility-first responsive styling
- **Lucide React** (`lucide-react`) — Functional open-source icon library
- **Express 4** (`express`, `cors`) — Lightweight Node.js REST microservice for email & fraud endpoints
- **Nodemailer** (`nodemailer`) — Outbound Gmail SMTP status notification delivery

### Cloud Infrastructure & External Services
- **Firebase Authentication** — Email/password authentication and role gating
- **Cloud Firestore** — Real-time NoSQL database (`onSnapshot` live listeners, subcollections, and security rules)
- **Firebase Storage** — Supporting document and lacking-requirement file uploads
- **Firebase Multi-Site Hosting** — Separate production web hosting for Student and Registrar portals
- **Firebase Admin SDK & Cloud Functions v2** (`firebase-admin`, `firebase-functions`) — Server-side Firestore triggers, scheduled checks, and secure admin writes
- **Render.com (Free Tier)** — Hosting platform for the standalone Node.js + Express email/fraud microservice
- **Google Fonts** — `IBM Plex Sans` and `IBM Plex Mono` typefaces
