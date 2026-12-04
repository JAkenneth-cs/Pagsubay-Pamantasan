# DocTrack (Pagsubay-Pamantasan) — Possible Judge Questions & Answers

Concise, accurate answers for hackathon presentation and panel defense.

---

## 1. Problem & Product Fit

**Q1. How is DocTrack different from Google Forms or an existing school portal?**
> Google Forms only collects submissions; it has no live 4-stage tracking, no CSV roster verification, no lacking-document upload loop, no 24-hour delay alerts, and no real-time turnaround analytics. DocTrack handles the full lifecycle from verification to release in real time.

**Q2. Why did you build a web app instead of a native mobile app?**
> A responsive web app works immediately on any phone or desktop browser with zero installation barrier, faster onboarding for students and alumni, and lower maintenance cost for university IT teams.

**Q3. Why are the Student Portal and Registrar Dashboard deployed as two separate websites?**
> Separating them into `pagsubay-pamantasan.web.app` (Students) and `pagsubay-pamantasan-registrar.web.app` (Registrar Admin) enforces cleaner role separation, simpler bookmarking for staff, and prevents students from stumbling into administrative views.

---

## 2. Security, Anti-Fraud & Privacy

**Q4. How do you prevent fake accounts or unauthorized people from requesting student records?**
> Three layers: (1) Firebase Authentication, (2) Registrar Roster Verification that automatically cross-checks every student's ID, name, and course against an uploaded CSV roster before unlocking requests, and (3) Firestore Security Rules enforcing that only verified students can create requests and only for their own UID.

**Q5. Can a student view another student's requests or fraud risk score?**
> No. Firestore Security Rules restrict students to reading only their own `students/{uid}` profile, `requests`, and `lackingDocuments`. The `fraudAssessments` collection is strictly locked to registrar admins only, so students can never read or write anomaly scores.

**Q6. How do you handle authorized representative pickups securely?**
> When a student chooses **Authorized representative pickup**, the form requires the representative's full name and valid ID number, and instructs them to bring a signed authorization letter, a photocopy of the student's ID, and their own valid ID at Registrar Windows 1–4.

**Q7. Where are API keys and secrets stored?**
> Gemini API keys and Gmail App Passwords are never exposed in the frontend bundle. They live strictly server-side as environment variables/secrets in the Render Express backend and Firebase Cloud Functions.

---

## 3. Architecture, Multi-Tenancy & Cost

**Q8. How does your multi-tenant Institution layer work?**
> Each university has a document in `institutions/{slug}` storing its name, slug, email domain, primary color, logo, and offered document types. URLs like `/usp-cebu/login` and `/del-norte-college/login` load that school's branding dynamically and scope all Firestore queries (`students`, `requests`, `roster`, `lackingDocuments`, `analytics`) by `institutionId`.

**Q9. How fast can a new school onboard onto DocTrack?**
> Under 60 seconds using the public `/onboard` screen: enter the institution name, slug, email domain, brand color, optional logo, and document types, then launch straight into the school's live branded portal.

**Q10. How much does this cost to run? Can public or smaller schools afford it?**
> It runs completely on free-tier infrastructure: Firebase Spark Plan (Auth, Firestore, Storage, Multi-Site Hosting) plus a lightweight Node.js + Express backend on Render's free tier for Gmail SMTP notifications and Gemini fraud analysis—zero upfront cloud billing required.

**Q11. What happens if the email notification service is temporarily down?**
> Email delivery is decoupled and non-blocking. The status change is already committed in Firestore, the student's live stepper updates immediately, and the registrar sees a subtle non-blocking toast: *"Status updated. Email notification may be delayed."*

---

## 4. AI & Automation (Google Gemini)

**Q12. Where exactly is AI used in DocTrack, and is it actually necessary?**
> AI is used strictly where it adds operational value: (1) **ETA Predictor** turning queue size and historical averages into a plain-language estimate, (2) **Weekly Insight Summary** highlighting bottlenecks for registrars, (3) a **grounded Registrar FAQ** restricted strictly to official policy, and (4) **silent fraud/anomaly detection** flagging unusual request patterns for staff review.

**Q13. How does the AI fraud/anomaly detection work?**
> When a request is submitted, the backend silently evaluates five signals: 7-day repeat requests for the same document, 24-hour total request volume, copy count (> 5), purpose specificity, and off-hours submission. Gemini returns a strict JSON risk score (`low` / `medium` / `high`) saved to registrar-only `fraudAssessments`, with a deterministic rule fallback if Gemini is unavailable.

**Q14. How do you stop the FAQ chatbot from hallucinating or answering unrelated questions?**
> The FAQ endpoint uses a strict system instruction grounded exclusively in the hardcoded Registrar FAQ context block (document requirements, pickup rules, office hours). Any out-of-scope question receives a fixed institutional refusal message.

**Q15. How are average completion times and 24-hour delays calculated?**
> Every status change writes a timestamped entry to the immutable `requests/{id}/statusHistory` subcollection. Real-time analytics compute completion duration from `Pending` to `Ready for Pickup` / `Released`, and any active request unchanged for 24+ hours is flagged with an amber alert.

---

## 5. Workflows, Scalability & Roadmap

**Q16. How do you handle a student who has lacking requirements like Form 137 or Clearance?**
> Registrars flag the missing requirement in the **Lacking Docs** tab. It appears immediately in the student's Overview container and **Lacking** nav tab with an amber indicator so the student can upload the file (PDF/JPG/PNG) or submit a note, and the registrar can view the file and mark it **Cleared** in one click.

**Q17. Can the Registrar view supporting documents uploaded by students?**
> Yes. Both supporting documents attached to requests (on the **Document Requests** tab) and uploaded lacking requirements (on the **Lacking Docs** tab) appear as clickable links that open directly in a new tab for staff verification.

**Q18. What happens if a student requests multiple documents at once?**
> The Request form supports adding multiple document line items (both presets and custom typed documents) in a single submission. On the Overview tab, a single top progress bar slides side-to-side (swipe or arrows) to track each active document, and automatically disappears once all requests are marked **Released**.

**Q19. What are your next steps after this hackathon?**
> Integrating online payment verification (GCash/Maya/university cashier receipts), SMS notifications for students without stable internet, custom Firebase Auth claims for multi-staff role management per institution, and SIS/ERP API sync.
