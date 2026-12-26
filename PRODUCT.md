# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

General English learners with a strong career and exam edge — working professionals preparing for interviews, emails, and presentations, alongside IELTS and academic exam candidates building daily fluency and precision.

## Product Purpose

Linguafy is an AI-powered English training studio that replaces passive correction with active mastery. Learners diagnose their exact CEFR level (`A1–C2`) and 15-topic grammar profile via an adaptive placement test, then practice across Writing Studio, Grammar Lab, Daily Vocabulary, IELTS Exam Prep, and Roleplay Conversation while tracking confidence, speed, and weekly growth.

## Positioning

Unlike passive grammar checkers that rewrite text for the user or gamified apps that treat lucky guesses as mastery, Linguafy pairs context-aware AI coaching with confidence-weighted, pace-aware diagnostics (`C2` calibration & CPV testing) across reading, writing, grammar, vocabulary, and conversation.

## Operating Context

Web workspace accessed on desktop and mobile (`http://localhost:5173` locally, `https://linguafy.vercel.app` in production) backed by Express + Groq AI + optional Supabase PostgreSQL. Signed-out visitors arrive at a welcome entry experience with inline Sign In / Sign Up; authenticated learners without a completed placement test complete the 30-question adaptive CPV Placement Test first before unlocking the full 7-module workspace.

## Capabilities and Constraints

- **7-Module Authenticated Workspace:** Overview (Dashboard), Placement Test (30-question CPV adaptive test with confidence & pace tracking), Writing Studio (context-aware AI analysis with comprehension gate), Grammar Lab (pillar-filtered drills with confidence scoring), Vocabulary (daily word + sentence evaluation + 3-correct-use mastery), Exam Prep (40-minute timed IELTS Writing Task 2 scorer), and Roleplay (multi-turn scenario chat with silent grammar notes).
- **Backend API Contract:** All requests go through `src/api.js` (`VITE_API_URL` / `http://localhost:4000`) using Bearer tokens in `localStorage` (`linguafy_token`, `linguafy_user`). Must support both local in-memory mode and Supabase mode seamlessly.
- **Confirmed Stack:** React + Vite (`react`, `react-dom`, `lucide-react`), vanilla/modular CSS with `:root` design tokens.

## Brand Commitments

- **Name:** Linguafy
- **Brand Assets:** Official favicons and app icons extracted from `linguafy-brand-assets.zip` into `public/` (`favicon.ico`, `linguafy-icon-192.png`, `linguafy-icon-512.png`, etc.).
- **Visual Direction:** Delegated to custom design architecture — no legacy CSS/UI carried over.

## Evidence on Hand

- Live Express backend endpoints (`/api/auth/*`, `/api/placement/*`, `/api/user/progress`, `/api/feedback/*`, `/api/drills/grammar`, `/api/vocabulary/daily`, `/api/exam/submit`, `/api/conversation/send`).
- 30-question CPV adaptive placement question bank (`backend/src/data/placement_questions.json`).
- **Absences (do not invent):** No customer testimonials, user count claims, press quotes, or external company logos exist. Any illustrative example in UI must be clearly demonstration/product UI, never fabricated social proof.

## Product Principles

1. **Active Mastery Over Passive Fixes:** Surface mistakes, confidence blind spots, and register choices clearly so learners build real skill.
2. **Earned Familiarity in the Workspace:** Once inside the 7-module trainer, speed, scanability, keyboard focus, and clear state feedback (`loading`, `empty`, `error`, `success`) lead.
3. **Truthful Metrics Only:** Display only real numbers returned by the backend API or computed from the learner's session; never invent scores or social proof.
4. **Accessible & Calm Under Pressure:** Timed tests (Placement, 40-min IELTS) must keep hierarchy calm, readable, and free of layout shifts.
