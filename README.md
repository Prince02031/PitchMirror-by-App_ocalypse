<div align="center">

# PitchMirror

**Speak with poise. Get honest feedback.**

An AI interview and IELTS speaking coach for Bangladesh — carrier-billed on Banglalink,
with browser-local video for individuals and private mentor review for institutions.

[![React](https://img.shields.io/badge/React-19.3-61DAFB?logo=react&logoColor=black&style=flat-square)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?logo=typescript&logoColor=white&style=flat-square)](https://www.typescriptlang.org)
[![Node](https://img.shields.io/badge/Node-24-339933?logo=node.js&logoColor=white&style=flat-square)](https://nodejs.org)
[![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003B57?logo=sqlite&logoColor=white&style=flat-square)](https://sqlite.org)
[![AppLink](https://img.shields.io/badge/Banglalink-AppLink-F16724?style=flat-square)](https://dev.applink.com.bd)
[![Status](https://img.shields.io/badge/status-live%20prototype-2ea44f?style=flat-square)](#status)

[Live app](https://pitch-mirror-by-app-ocalypse.vercel.app/) ·
[API health](https://pitchmirror-by-appocalypse-production.up.railway.app/api/health) ·
[2-minute demo](https://youtu.be/wKP-Qu7tG1c) ·
[Source](https://github.com/Prince02031/PitchMirror-by-App_ocalypse)

Built for **AppQuest 2.0** · Theme 2: Human Potential, Health & Society · Category 05: EdTech & Future of Work · UN SDG 4 & 8

</div>

---

## What it is

Students in Bangladesh get polite feedback instead of objective diagnostics. International AI
interview tools cost USD 15–49/month and need cards most students do not have. Career centres
still screen spoken English by hand.

PitchMirror addresses all three problems in one product:

- **Individual workspace** — practise Job Interview or IELTS Speaking in the browser. MediaPipe
  measures gaze, posture and gestures locally. Browser speech recognition tracks WPM, pauses,
  STAR beats, IELTS parts and Banglish fillers. Individual video stays in IndexedDB.
- **Institution workspace** — admins invite learners and mentors with one-use links. Learners
  practise privately, then choose when to share a report and a private video copy with assigned
  mentors. Admins see aggregate metrics, not raw reports or video.
- **Carrier billing** — BDT 5 per report through two-step CaaS OTP, or BDT 15/week through a
  subscription. No card, no bKash pin. The charge comes from the Banglalink balance.
- **SMS follow-up** — a pocket cheat-sheet after practice, plus a one-hour pre-interview reminder.

> **Status:** hackathon prototype. AppLink live mode is configured for `APP_019180`; AI models are
> optional free-tier services. IELTS bands and readiness scores are practice estimates, not official
> scores.

---

## Product surfaces

| Surface | Who it is for | What it does |
|---|---|---|
| **For myself** | Students, fresh graduates, IELTS candidates | Job/IELTS arenas, local vision, AI or predefined questions, scored report, local replay, SMS rewrite, BDT 5/15 billing |
| **For institution** | Career centres, universities, IELTS academies | Admin workspace, one-use invites, default cohort, People list, mentor queue, revocable report + video sharing |
| **Mentor view** | Assigned mentors | Full shared report: video, transcript, metrics, STAR/IELTS, feedback |
| **Simulator** | Judges and developers | Mock CaaS, SMS, MO webhook and webhook inspector; hidden in live mode |

### The two arenas

| Arena | Route | Run shape | Rubric |
|---|---|---|---|
| **Job Interview** | `/arena/interview` | 3 competencies × (15 s think + 90 s answer) | STAR 30 · Ownership 20 · Impact 25 · Delivery 25 |
| **IELTS Speaking** | `/arena/ielts` | Part 1 (4 questions) → Part 2 (60 s prep + 120 s talk) → Part 3 (3 questions) | Fluency 25 · Lexis 25 · Grammar 25 · Pronunciation 25 |

Each arena has a briefing, question-source choice, timers, live cues and a report with rubric
breakdown, per-question STAR, transcript and timeline pins.

---

## Architecture

PitchMirror splits compute across **five tiers** so high-bandwidth media processing happens locally in the browser while carrier billing, role-based access control, and persistent state stay isolated on a single-instance backend with a static egress IP.

### 1. System Topology (5-Tier Architecture)

```mermaid
flowchart TB
    subgraph T1["Tier 1 · Browser Client (React 19 + Vite 8)"]
        direction TB
        UI["ArenaRunner · Report · Progress · OrgScreen"]
        CAM["getUserMedia (Video + Audio)"]
        MP["MediaPipe HolisticLandmarker<br/>(~10 FPS · local WASM + 13.6 MB task model)"]
        WA["WebAudio RMS Analyser<br/>(120 ms tick · VAD 0.018 · pause ≥1.2 s)"]
        WS["Web Speech API (en-IN)<br/>+ Banglish Localization (মানে · আসলে · এইটা)"]
        REC["MediaRecorder (VP9/VP8/MP4)"]
        IDB[("IndexedDB<br/>pitchmirror-db.videos")]
        RULES["Deterministic Rule Engine & Pin Merger<br/>(lib/rules.ts · lib/pins.ts · lib/fillers.ts)"]

        UI --> CAM
        CAM --> MP & WA & WS & REC
        REC --> IDB
        MP & WA & WS --> RULES
    end

    subgraph T2["Tier 2 · Same-Origin Proxy (Vercel)"]
        VPROXY["Vercel rewrite (/api/:path*)<br/>First-party cookies: pm_token & pm_guest<br/>(HttpOnly · SameSite=Lax · Secure in production)"]
    end

    subgraph T3["Tier 3 · Application API & Workers (Railway · Node.js 24 + Express 5)"]
        direction TB
        AUTH["Auth Middleware (src/auth.ts)<br/>withUser · withOptionalUser · withSession"]
        RBAC["Org Access Guard (src/orgAccess.ts)<br/>owner · assigned mentor · admin aggregate-only"]
        ROUTERS["REST Routers<br/>auth · sessions · billing · sms · ai · orgs · video · cohorts"]
        HOOKS["4 Idempotent Webhooks (src/webhooks/applink.ts)<br/>200 S1000 ack-first · queueMicrotask · password strip"]
        JOBS["Background Workers (src/jobs.ts · video.ts)<br/>5m CaaS reconcile · 1m SMS reminders · 1m sub expiry · 24h video cleanup sweep"]
    end

    subgraph T4["Tier 4 · Persistent Volume (/data on Railway)"]
        SQLITE[("SQLite (node:sqlite · WAL)<br/>/data/pitchmirror.db · 21 tables")]
        VDISK[("Private Video Disk<br/>/data/videos · 150 MB cap · HTTP Range 206")]
    end

    subgraph T5["Tier 5 · External Gateways"]
        FIXIE["Fixie Static Egress Proxy<br/>(Runtime-only · NODE_USE_ENV_PROXY=1)"]
        APPLINK["Banglalink AppLink (api.applink.com.bd)<br/>OTP · CaaS · Subscription · MT/MO SMS"]
        OPENROUTER["OpenRouter Free-Model Pool<br/>Live :free discovery · separate generation/evaluation keys · fidelity guard"]
        FIREBASE["Google Firebase Auth<br/>RS256 x509 cert verification"]
    end

    UI <-->|"HTTPS (same origin)"| VPROXY
    VPROXY <-->|"HTTPS proxy"| AUTH
    AUTH --> RBAC --> ROUTERS
    ROUTERS <--> SQLITE
    ROUTERS <--> VDISK
    JOBS --> SQLITE & VDISK
    ROUTERS -->|"AppLink client (15s timeout)"| FIXIE --> APPLINK
    JOBS --> FIXIE
    APPLINK -->|"4 carrier callbacks"| HOOKS --> SQLITE
    ROUTERS -->|"Generate plans · evaluate · polish"| OPENROUTER
    AUTH -->|"Verify ID token"| FIREBASE
```

| System architecture | Two-step CaaS flow |
|---|---|
| ![Architecture](pitchmirror-pro/docs/diagrams/architecture.png) | ![CaaS flow](pitchmirror-pro/docs/diagrams/caas-flow.png) |

#### Tier Breakdown

1. **Tier 1 — Browser Runtime & On-Device Multimodal Engine (`client/src/lib/`)**
   - **Computer Vision (`vision.ts`):** Loads `@mediapipe/tasks-vision` from local `/wasm` and `/models/holistic_landmarker.task` with a 4-stage delegate fallback (`GPU+blendshapes` → `CPU+blendshapes` → `GPU` → `CPU`). Computes aspect-corrected 3D head roll/yaw/pitch, iris/blendshape gaze deviation (lost-face frames score `0`), shoulder tilt, neck-to-shoulder slouch ratio, 3D forward lean, and rolling 20-frame shoulder sway (`fidget`).
   - **Audio & Speech (`speech.ts`, `fillers.ts`, `ArenaRunner.tsx`):** WebAudio `AnalyserNode` samples time-domain RMS every `120 ms` to detect active speech (`RMS > 0.018`) and silence gaps (`≥ 1.2 s`). In parallel, browser `SpeechRecognition` (`en-IN`, `maxAlternatives = 3`) streams utterances through `localizeBanglish()` and `pickFillerText()` so English speech stays English while `mane`, `ashole`, and `aita` normalize to `মানে`, `আসলে`, and `এইটা`.
   - **Pin Merger (`pins.ts`):** Combines vision events (`gaze < 45` for `≥ 1.5 s`, `posture < 62` for `≥ 2 s`, head tilt `≥ 15°`, open-hand gestures), speech pauses (`≥ 2.0 s`), and character-interpolated filler timestamps. Drops fillers inside pauses, deduplicates same-type pins within a `4 s` window keeping higher severity, and caps output at `40` pins.
   - **Local Video (`recorder.ts`):** Feature-detects `video/webm;codecs=vp9,opus` → `vp8,opus` → `video/webm` → `video/mp4` at `2.5 Mbps` and writes blobs to IndexedDB (`pitchmirror-db.videos`).

2. **Tier 2 — Same-Origin Proxy (`client/vercel.json`)**
   - Rewrites `/api/:path*` to the Railway origin at the edge, so the browser sees one origin.
   - Keeps browser requests same-origin so session (`pm_token`) and guest (`pm_guest`) cookies use `HttpOnly; SameSite=Lax` (`Secure` in production) without CORS preflights or third-party cookie blocking.

3. **Tier 3 — Application API & In-Process Workers (`server/src/`)**
   - **Environment Gate (`config.ts`):** Single environment reader; fails startup if credentials are missing or if only one of `APPLINK_CAAS_DEBIT_URL` / `APPLINK_CAAS_OTP_VERIFY_URL` is set.
   - **AppLink Client (`applink/client.ts`):** Single `post()` helper with a `15 s` timeout, string-typed payloads, `toTelAddress()` normalization, `formatAmount()` validation, `tel:all` broadcast confirmation guard, and status-code classification (`pending`, `configuration`, `user-state`, `transient`, `client`).
   - **Scheduled Workers (`jobs.ts`, `routes/video.ts`):** Unref'd interval workers handle 5-minute stuck CaaS reconciliation (`> 30 min` marked `UNKNOWN`, never re-debited), 1-minute pre-interview SMS reminders, 1-minute subscription expiry & 6-hour webhook dedupe cleanup, and 24-hour shared video retention cleanup.

4. **Tier 4 — Persistent Volume (`/data` on Railway, `db/index.ts`, `routes/video.ts`)**
   - **SQLite WAL (`/data/pitchmirror.db`):** Built-in `node:sqlite` with `WAL` journaling, `foreign_keys = ON`, and `5000 ms` busy timeout across 21 tables.
   - **Private Video Disk (`/data/videos`):** Stores opt-in institution-shared WebM/MP4 files (`150 MB` limit), streamed only through authenticated HTTP `Range` (`206 Partial Content`) endpoints.

5. **Tier 5 — External Gateways & Runtime-Only Static Egress (`server/start.sh`, `ai/openrouter.ts`)**
   - **Runtime-Only Fixie Proxy (`start.sh`):** Exports `NODE_USE_ENV_PROXY=1` and `HTTPS_PROXY=$FIXIE_PROXY_URL` only when the container starts so build-time `mise`/`npm` traffic never routes through Fixie, while runtime AppLink calls egress from the allow-listed static IP.
   - **OpenRouter & Firebase Gateways:** Live `:free` model discovery with separate generation and evaluation keys (`OPENROUTER_API_KEY` / `OPENROUTER_EVAL_API_KEY`), and cached Google x509 certificates for RS256 Firebase ID-token verification.

#### Deployment Topology

| Layer | Host / Service | Responsibility | Persistent State |
|---|---|---|---|
| **Client** | Vercel static hosting | React SPA, MediaPipe assets, `/api/:path*` rewrite | None (IndexedDB stays in the learner's browser) |
| **API** | Railway container (`Node.js 24`) | Express routes, auth, RBAC, billing, SMS, AI orchestration, webhooks, workers | `/data` volume only |
| **Database** | Railway volume | SQLite WAL, 21 tables, foreign keys, 5 s busy timeout | `/data/pitchmirror.db` |
| **Video store** | Railway volume | Opt-in institution-shared video files, 150 MB upload cap | `/data/videos` |
| **Static egress** | Fixie proxy | Allow-listed source IP for AppLink calls | None |
| **Carrier** | Banglalink AppLink | OTP, CaaS, subscription, MT/MO SMS, four callbacks | Carrier-side ledger |
| **Identity** | Firebase Auth | Google and email-link sign-in; RS256 ID tokens | Firebase project |
| **AI** | OpenRouter | Optional question generation, STAR evaluation, polished rewrite | None (request-scoped) |

**Trust boundaries**

- The browser never receives `APPLINK_APP_ID`, `APPLINK_PASSWORD`, JWT secrets, or OpenRouter keys.
- Vercel keeps cookies first-party; Railway validates its own signed JWT on every protected route.
- AppLink callbacks enter through public HTTPS routes, acknowledge `200 S1000` first, then verify `applicationId`, deduplicate, and process asynchronously.
- Institution video is served only through authenticated report routes, never as a public static directory.

---

### 2. Multimodal Practice & Scoring Pipeline

```mermaid
sequenceDiagram
    autonumber
    actor Learner
    participant AR as ArenaRunner (Browser)
    participant CV as MediaPipe + WebAudio + WebSpeech
    participant IDB as IndexedDB (Local Video)
    participant AI as Express /api/ai/* (OpenRouter)
    participant API as Express /api/sessions/analyze

    Learner->>AR: Start Arena (Predefined or AI-generated stages)
    AR->>CV: Start camera/mic streams, 10 FPS landmarker, 120ms RMS, SpeechRecognition
    loop Every stage (Prep → Response)
        CV-->>AR: Live gaze %, posture %, WPM, RMS bars, Banglish-localized transcript
        AR-->>AR: Capture stage transcript delta & vision/pause pins
        opt Interview Arena & wordCount >= 8
            AR->>AI: POST /api/ai/interview/evaluate (async per-question STAR)
            AI-->>AR: 0-9 beat scores, evidence quotes, missing beats, rewrite
        end
    end
    Learner->>AR: Finish run
    AR->>IDB: Stop MediaRecorder & save video blob under localId
    AR->>AR: mergePins() + analyseWithRules() (deterministic baseline)
    opt Transcript >= 8 words
        AR->>AI: POST /api/ai/polish (rewrite + IELTS relevance review)
        AI-->>AR: isFaithful()-verified rewrite (or cleanPolishedText fallback)
    end
    AR->>API: POST /api/sessions/analyze (metrics, pins, analysis, stages)
    API-->>AR: Persisted report (redacted if locked; unlocked if subscribed / org learner)
```

---

### 3. Authentication, Session & RBAC Matrix

| Middleware / Guard | Cookie / Header | Behaviour in `live` mode | Who uses it |
|---|---|---|---|
| `withUser` (`src/auth.ts`) | `pm_token` (7-day JWT) or `Bearer` | Returns `401 E1313` if unauthenticated (falls back to `demoUser` in `mock` mode) | `/api/sessions/*`, `/api/reports/*`, `/api/billing/*`, `/api/sms/*`, `/api/orgs/*` |
| `withOptionalUser` (`src/auth.ts`) | `pm_token` if present, else `pm_guest` (30-day UUID) | Never blocks guests; keys rate limits by `user:<id>` or `guest:<cookie>:<ip>` | `/api/ai/interview/plan`, `/api/ai/ielts/plan`, `/api/ai/interview/evaluate`, `/api/ai/polish` |
| `withSession` (`src/auth.ts`) | `pm_token` (strict, no demo fallback in any mode) | Returns `401 E1313` if no verified session cookie exists | `GET /api/auth/me` (institution sign-in state check) |

| Role (`src/orgAccess.ts`) | Report & Transcript Access | Video Access | Admin / Cohort Mutations |
|---|---|---|---|
| **Individual (`individual`)** | Own reports only (locked until BDT 5 CaaS or BDT 15 pass) | Local IndexedDB only (`zero cloud`) | None |
| **Institution Learner (`org_learner`)** | Own reports (auto-unlocked while membership is `active`) | Local IndexedDB + can upload/delete private server copy on share | Can accept 1-use invite, share report, and revoke share |
| **Institution Mentor (`org_mentor`)** | Full report (`unlocked = true`) only when assigned to cohort **and** share is active | Authenticated HTTP Range stream (`/api/reports/:id/video`); logs 30m-deduped `mentor_views` | Can post mentor feedback (`POST /api/org/mentor/reports/:id/feedback`) |
| **Institution Admin (`org_admin`)** | **Denied** raw learner reports (`canViewReport` returns `false`) | **Denied** raw learner video | Create org, issue/revoke 1-use invites, remove members, view aggregate readiness and the People list |

---

### 4. Two-Step Carrier Billing & Webhook Settlement Sequence

```mermaid
sequenceDiagram
    autonumber
    actor User as Banglalink Subscriber
    participant UI as Report Screen
    participant API as Express Billing + Charge
    participant DB as SQLite Ledger
    participant AL as Banglalink AppLink

    User->>UI: Click "Charge BDT 5 via Banglalink"
    UI->>API: POST /api/billing/caas/initiate { reportId }
    API->>DB: Check existing PENDING/OTP_SENT/VERIFIED tx (reuse if present)
    API->>DB: INSERT transactions (external_trx_id, status='PENDING', amount_bdt=500)
    API->>AL: POST /caas/direct/debit (externalTrxId, amount:"5.00", Currency:"BDT")
    AL-->>API: 200 OK · statusCode: "P1003" + 31-digit requestCorrelator
    API->>DB: UPDATE transactions SET status='OTP_SENT', correlator=requestCorrelator
    API-->>UI: P1003 (OTP sent — nothing charged yet)
    User->>UI: Enter 6-digit carrier SMS OTP
    UI->>API: POST /api/billing/caas/verify { externalTrxId, otp }
    API->>AL: POST /caas/otp/verify (referenceNo: requestCorrelator, otp, sourceAddress)
    AL-->>API: 200 OK · statusCode: "S1000"
    API->>DB: UPDATE transactions SET status='VERIFIED'
    AL->>API: POST /api/applink/caas/charging-notification (externalTrxId, statusCode, paidAmount, balanceDue)
    API-->>AL: Immediate 200 {"statusCode":"S1000","statusDetail":"Success"}
    API->>DB: Dedupe (charge:externalTrxId:statusCode) + settleChargingNotification()
    Note over API,DB: Requires statusCode=="S1000", paidAmount >= 500 poisha, balanceDue == 0.<br/>Partial payments mark PARTIAL and never unlock.
    API->>DB: UPDATE transactions SET status='SETTLED' & UPDATE reports SET unlocked=1
```

---

### 5. Database Schema (SQLite WAL — 21 Tables)

All tables live in `server/src/db/index.ts` under `PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;`.

| Domain | Tables | Key Columns & Purpose |
|---|---|---|
| **1. Core Identity & Practice** | `users`, `otps`, `sessions`, `reports` | `users` stores `msisdn` (or `firebase:<uid>`), `firebase_uid`, `email`, and local subscription mirror (`sub_status`, `sub_expires_at`, `sub_confirmed_at`). `otps` stores 5-min TTL codes (`max 5 attempts`). `sessions` stores mode, prompt, duration, vision summary, and `scheduled_interview_at`. `reports` stores `unlocked`, `readiness_score`, `report_json`, and 12-char `share_code`. |
| **2. Carrier Ledger & Webhooks** | `transactions`, `consent_log`, `sms_log`, `webhook_logs`, `webhook_dedupe` | `transactions` tracks `external_trx_id` (PK), `amount_bdt` (in poisha), `correlator`, `internal_trx_id`, `status` (`PENDING` / `OTP_SENT` / `VERIFIED` / `SETTLED` / `PARTIAL` / `FAILED` / `UNKNOWN`), and `simulated`. `consent_log` records disclosure wording and amount in poisha. `webhook_dedupe` enforces idempotency across a 6-hour rolling window. |
| **3. B2B Institution & Private Video** | `orgs`, `org_members`, `org_invites`, `org_cohorts`, `org_cohort_members`, `mentor_assignments`, `report_shares`, `video_assets`, `mentor_views`, `mentor_feedback` | `orgs` tracks `plan`, `seats`, and billing metadata. `org_invites` stores 14-day, one-use invite codes (`accepted_at`). `report_shares` tracks revocable cohort-scoped shares (`revoked_at`). `video_assets` maps `report_id` to private disk `storage_key`, `mime_type`, and `bytes`. `mentor_views` logs 30-minute deduplicated views. |
| **4. Legacy Cohort Challenge** | `cohorts`, `candidates` | Supports the standalone SIM-verified cohort challenge and candidate leaderboard (`/cohorts`). |

---

### 6. Privacy, Data Boundaries & Retention Matrix

| Data Asset | Individual Mode (`For myself`) | Institution Mode (`For institution`) | Who Can Access | Retention & Deletion |
|---|---|---|---|---|
| **Camera Video** | Stored in browser **IndexedDB only** (`zero cloud`) | Uploaded to `/data/videos` **only after learner clicks Share** | Owner; assigned cohort mentor while share is active (**never** org admin) | Deleted on report delete, or auto-purged after `VIDEO_RETENTION_DAYS` (90d) |
| **Raw Microphone Audio** | WebAudio RMS is computed locally; browser Web Speech recognition may use the browser vendor's service | Same; no audio file is created by PitchMirror | PitchMirror never receives a separate audio stream | Discarded when the stream stops; a shared institution video keeps its audio track until deletion or retention expiry |
| **Speech Transcript & Metrics** | Stored in `reports.report_json` (redacted until unlocked) | Stored in `reports.report_json` (auto-unlocked for active org learners) | Owner; assigned cohort mentor while share is active | Deleted when owner deletes the report |
| **AI Transcript & Answer Text** | Phone numbers and emails are regex-stripped (`stripPii`) from answer/polish payloads before the OpenRouter call | Same stripping; no chat history persisted | Ephemeral request to OpenRouter free models | Not stored as conversation history |
| **AppLink Credentials** | `server/.env` / Railway variables only | Same — server-side only | Backend process only; `password` stripped from all webhook logs | Rotated via host secret manager |

---

### 7. Fault-Tolerance & Deterministic Fallbacks

| Failure Scenario | Detection Mechanism | Automatic Fallback Behaviour |
|---|---|---|
| **OpenRouter rate limit (`429`), bad key (`401`), or timeout (`>12s`)** | `generateStructured()` catches HTTP/Zod errors across up to 6 models within a 18–22 s deadline | Question generation falls back to curated predefined sets; STAR scoring falls back to `ruleStarEvaluation()`; polish falls back to deterministic `fallbackPolish()` (`cleanPolishedText`). |
| **AI hallucinates unsupported content in a rewrite** | `isFaithful()` requires `≥ 50%` stemmed content-token overlap with the transcript | Rejects the rewrite and falls back to `cleanPolishedText(transcript)`. |
| **Camera blocked, busy, or unavailable** | `enableCamera()` catches `NotAllowedError` / `NotFoundError` / `NotReadableError` | Offers **Continue with microphone only** (`visionAvailable: false`); delivery score re-weights to `60% pace + 40% fillers` so gaze/posture are not penalized. |
| **Browser lacks Web Speech API (Firefox / Safari)** | `browserSpeechSupported()` checks `SpeechRecognition ?? webkitSpeechRecognition` | Marks `transcriptSource: "none"` and `confidence: "estimated"`; scores delivery from MediaPipe + WebAudio RMS pauses/WPM. |
| **Carrier webhook redelivery or malformed JSON** | Express error middleware on `/api/applink/*` + `isDuplicateWebhook()` SQLite PK check | Always returns HTTP `200 S1000` immediately to prevent carrier retry storms; duplicate keys are ignored inside `queueMicrotask`. |
| **CaaS charge abandoned or notification delayed** | 5-minute reconciliation worker checks `PENDING` / `OTP_SENT` rows older than 30 minutes | Marks row `UNKNOWN` for audit without ever re-running `/caas/direct/debit` or rolling a new `externalTrxId`. |

---

## Features

- **Two distinct arenas** — Job Interview with STAR scoring, and IELTS Speaking Parts 1–3. Different
  stages, timers, prompts, rubrics and reports.
- **Predefined or AI questions** — curated sets work offline; optional free-model generation uses
  OpenRouter with a fallback chain. If AI fails, the predefined set remains.
- **On-device vision** — MediaPipe Holistic (478 face, 33 pose, 2×21 hand landmarks), roll-corrected
  gaze, iris/blendshape eye contact, shoulder tilt, slouch, fidget and gestures.
- **Speech and fillers** — browser Web Speech API for the transcript; English and Banglish fillers
  (`mane`, `ashole`, `aita`) with timeline pins.
- **Per-answer STAR review** — AI scores each interview answer independently; the rule engine is the
  fallback. IELTS adds content relevance and band caps for off-topic or insufficient answers.
- **Faithful rewrite** — AI rewrites are checked against the transcript with a content-token
  fidelity guard. If AI is unavailable, the report falls back to a deterministic cleaned transcript,
  and the polished rewrite is delivered by SMS.
- **Local replay** — MediaRecorder → IndexedDB; clickable gaze, posture, filler and pause pins.
- **Carrier billing** — BDT 5 two-step CaaS or BDT 15/week subscription; consent recorded; STOP
  anytime.
- **Institution workflow** — admin/mentor/learner roles, one-use invites, default cohort, report
  sharing, private video, mentor feedback, revoke.
- **Background jobs** — charge reconciliation, one-hour reminders, subscription expiry mirroring,
  webhook dedupe cleanup and video retention.

---

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | React 19, Vite 8, TypeScript 7, Tailwind CSS 4, Zustand, Lucide |
| Vision | `@mediapipe/tasks-vision` with local WASM/model assets |
| Charts | Chart.js 4 + react-chartjs-2 |
| Local media | MediaRecorder, Web Audio, IndexedDB (`idb`) |
| Backend | Node.js 24, Express 5, TypeScript 7, `tsx` |
| Database | SQLite via built-in `node:sqlite` (WAL) |
| Validation | Zod 4 |
| Auth | JWT in an httpOnly cookie; Firebase ID-token verification for institution login |
| Carrier | Banglalink AppLink — OTP, CaaS, subscription, SMS |
| AI | OpenRouter free models; deterministic rule fallback |
| Hosting | Vercel (client + `/api` rewrite), Railway (API + volume), Fixie (static egress) |

---

## Quick start

### Requirements

- Node.js **22.5+** (`node:sqlite` is built in; developed on Node 24)
- npm 10+
- Chrome or Edge for browser speech recognition
- Camera and microphone for vision/video; microphone-only practice is supported

### 1. Clone

```bash
git clone https://github.com/Prince02031/PitchMirror-by-App_ocalypse.git
cd PitchMirror-by-App_ocalypse/pitchmirror-pro
```

### 2. Install

```bash
cd server
npm install

cd ../client
npm install
```

### 3. Configure the server

```bash
cd ../server
cp .env.example .env        # Windows: Copy-Item .env.example .env
```

Set at minimum:

```dotenv
APPLINK_APP_ID=APP_000001
APPLINK_PASSWORD=demo-only
JWT_SECRET=replace_with_64_random_characters
APPLINK_MODE=mock
```

`APPLINK_MODE=mock` is the default. It needs no AppLink account and makes no carrier call.

Generate a local JWT secret:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

### 4. Configure institution login (optional)

Copy `client/.env.example` to `client/.env` and set:

```dotenv
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_MESSAGING_SENDER_ID=
```

Put the same project id in `server/.env` as `FIREBASE_PROJECT_ID`.

Enable **Google** and **Email link (passwordless sign-in)** in Firebase Authentication, and add
`localhost` plus the production domain to **Authentication → Settings → Authorized domains**.

Without Firebase config, institution sign-in still works with phone OTP.

### 5. Run

```bash
# terminal 1
cd server
npm run dev        # API on http://localhost:4000

# terminal 2
cd client
npm run dev        # UI on http://localhost:5173
```

Open **http://localhost:5173**. Vite proxies `/api` and `/webhooks` to port 4000.

### 6. Build

```bash
cd client && npm run build      # typecheck + static bundle in client/dist
cd ../server && npm run build   # TypeScript output in server/dist
```

---

## Configuration

All server secrets live in `server/.env`. Firebase web config lives in `client/.env`.

| Variable | Required | Purpose |
|---|---|---|
| `PORT` | no | API port; defaults to `4000` |
| `NODE_ENV` | no | `production` marks the JWT cookie `Secure` |
| `JWT_SECRET` | **yes** | Signs the httpOnly session cookie |
| `APPLINK_APP_ID` | **yes** | AppLink application id |
| `APPLINK_PASSWORD` | **yes** | AppLink API password |
| `APPLINK_MODE` | no | `mock`, `simulator`, or `live` |
| `APPLINK_*_URL` | live only | One endpoint per provisioned service |
| `FIREBASE_PROJECT_ID` | optional | Verifies Firebase ID tokens for institution login |
| `DB_PATH` | no | SQLite path; `/data/pitchmirror.db` on Railway |
| `VIDEO_DIR` | no | Private shared-video directory; `/data/videos` on Railway |
| `VIDEO_RETENTION_DAYS` | no | Deletes shared video after this many days; default `90` |
| `SIMULATOR_ENABLED` | no | Hides the simulator when `false`; always hidden in live mode |
| `OPENROUTER_API_KEY` | optional | AI question generation |
| `OPENROUTER_EVAL_API_KEY` | optional | STAR review and polished rewrite |
| `OPENROUTER_MODELS` | optional | Ordered free-model fallback chain |
| `FIXIE_PROXY_URL` | deployment | Runtime-only static egress for AppLink |

See [`server/.env.example`](pitchmirror-pro/server/.env.example) and
[`client/.env.example`](pitchmirror-pro/client/.env.example) for the full list.

---

## AppLink integration

AppLink returns HTTP 200 for errors. The result is in `statusCode`.

| Flow | Endpoints | Behaviour |
|---|---|---|
| SIM binding | `POST /otp/request`, `POST /otp/verify` | One-time binding; issues the app JWT session |
| One-time charge | `POST /caas/direct/debit` → `P1003` + `requestCorrelator`, then `POST /caas/otp/verify` | `P1003` means OTP sent, **not charged** |
| Settlement | Charging notification webhook | Unlocks only after `S1000`, `paidAmount` and `balanceDue` are checked |
| Subscription | `POST /subscription/send` (`action:"1"` / `"0"`) + notify webhook | BDT 15/week; consent recorded; STOP anytime |
| SMS | `POST /sms/send` + MO receive + DLR | Pocket cheat-sheet, reminders, `STOP`, `PM TIPS`, `PM FEEDBACK` |

**Inbound callbacks**

| Callback | Path | Dedupe key |
|---|---|---|
| SMS received | `POST /api/applink/sms/receive` | `requestId` |
| Delivery report | `POST /api/applink/sms/report` | `requestId` + normalised status |
| Subscription notification | `POST /api/applink/subscription/notify` | `subscriberId` + `status` + `timeStamp` |
| Charging notification | `POST /api/applink/caas/charging-notification` | `externalTrxId` + `statusCode` |

All four acknowledge `200 S1000` before work, verify `applicationId` where present, deduplicate, and
strip `password` before logging.

**Charging rule:** persist `externalTrxId` before debit. A failed verification retries the same
`requestCorrelator`. Never start a second debit to retry a verification.

---

## API overview

| Area | Routes |
|---|---|
| Health | `GET /api/health` |
| Auth | `POST /api/auth/otp/request`, `/verify`, `/firebase`, `/logout`; `GET /api/auth/me` |
| Reports | `POST /api/sessions/analyze`; `GET /api/reports`, `/api/reports/:id`; `DELETE /api/reports/:id` |
| Sharing | `POST/DELETE /api/reports/:id/share`; `POST/GET/DELETE /api/reports/:id/video` |
| Billing | `POST /api/billing/caas/initiate`, `/verify`; `GET /api/billing/sub/status`; `POST /api/billing/sub/start`, `/stop` |
| AI | `GET /api/ai/status`; `POST /api/ai/interview/plan`, `/ielts/plan`, `/interview/evaluate`, `/polish` |
| Institutions | `POST/GET /api/orgs`, `/api/orgs/mine`, members, invites, cohorts, overview, billing |
| Mentor | `GET /api/org/mentor/reports`; `POST /api/org/mentor/reports/:id/feedback` |
| SMS | `POST /api/sms/send`, `/cheat-sheet`; `GET /api/sms/logs` |
| Webhooks | 4 AppLink callbacks listed above |
| Simulator | `POST /api/simulator/charge` (mock modes only) |

AI generation and evaluation allow guest access with a guest cookie and per-cookie/per-IP rate limits.
Billing, report ownership and institution actions still require a verified session.

---

## Deployment

### Vercel (frontend)

- Root directory: `pitchmirror-pro/client`
- Build command: `npm run build`
- Output: `dist`
- `client/vercel.json` rewrites `/api/*` to the Railway API, keeping cookies same-origin.
- Set `VITE_FIREBASE_*` at build time if institution Google/email login is enabled.

### Railway (API)

- Root directory: `pitchmirror-pro/server`
- Build: `npm ci --include=dev && npm run build`
- Start: `sh start.sh`
- Health check: `/api/health`
- Mount a volume at `/data` and set:
  - `DB_PATH=/data/pitchmirror.db`
  - `VIDEO_DIR=/data/videos`
- Set `FIXIE_PROXY_URL` at runtime only. Do not set `HTTPS_PROXY` as a build-time variable.
- Register all four public callback URLs in the AppLink portal and allow-list the Fixie egress IP.

### Production checklist

- [ ] `APPLINK_MODE=live` and real credentials in the host secret manager
- [ ] AppLink callback URLs registered
- [ ] Fixie egress IP allow-listed
- [ ] `/data` volume mounted; SQLite and video paths persistent
- [ ] Firebase authorized domain added
- [ ] Valid OpenRouter keys, or predefined questions only
- [ ] HTTPS with a complete certificate chain
- [ ] Rotate any credentials that have appeared in logs, screenshots, or chat

---

## Project structure

```text
PitchMirror-by-App_ocalypse/
├── README.md
├── docs/
│   ├── PitchMirror_Demo_Video_Brief.md
│   ├── PitchMirror-Pro-Concept-Brief.md
│   └── PitchMirror_Pro_Architecture_Corrected_v2.docx
└── pitchmirror-pro/
    ├── client/                 # React 19 + Vite SPA
    │   ├── public/models/      # MediaPipe model
    │   ├── public/wasm/        # MediaPipe runtime
    │   └── src/
    │       ├── components/     # AppShell, UI primitives
    │       ├── lib/            # api, arenas, rules, speech, vision, recorder
    │       └── screens/        # Landing, ArenaRunner, Report, Progress, Org
    ├── server/                 # Express 5 + TypeScript + SQLite
    │   ├── src/
    │   │   ├── ai/             # OpenRouter, interview, IELTS, evaluate, polish
    │   │   ├── applink/        # server-only carrier client
    │   │   ├── db/             # schema, seeds, helpers
    │   │   ├── routes/         # auth, sessions, orgs, video, billing, sms
    │   │   └── webhooks/       # four AppLink callbacks
    │   ├── data/               # local SQLite + private video (gitignored)
    │   ├── railway.toml
    │   └── start.sh
    ├── docs/
    │   ├── B2B_BUILD_CONTEXT.md
    │   └── diagrams/
    ├── BUILD_LOG.md
    └── README.md               # detailed application docs
```

---

## Status

- **Frontend:** deployed on Vercel; production alias serves the app and proxies `/api/*`.
- **API:** deployed on Railway; health reports `mode:"live"`, `applicationId:"APP_019180"`,
  `db:"/data/pitchmirror.db"`.
- **AppLink:** OTP, CaaS, subscription and SMS enabled; four inbound callbacks. Carrier test
  tariffs may differ from the commercial BDT 5/15 plan until the portal tariff is finalised.
- **AI:** optional free-model generation and evaluation; deterministic fallback remains.
- **Tests:** client build and server typecheck/build pass. No automated unit or integration suite yet.

---

## Limitations and roadmap

- IELTS bands and readiness scores are practice estimates, not official scores.
- Live AppLink traffic depends on carrier provisioning, allow-listed egress and callback registration.
- Institution seat plans and invoicing are manual; the UI stays minimal.
- Individual video is browser-local. Institution video is a private server copy after consent.
- No automated test suite yet.
- Roadmap: R2/S3 storage adapter, Vitest/Supertest, Redis-backed queue, custom domain, additional
  carrier partnerships.

---

## Documentation

| Document | Purpose |
|---|---|
| [`pitchmirror-pro/README.md`](pitchmirror-pro/README.md) | Detailed application and deployment guide |
| [`pitchmirror-pro/docs/B2B_BUILD_CONTEXT.md`](pitchmirror-pro/docs/B2B_BUILD_CONTEXT.md) | Institution/mentor/video build notes |
| [`pitchmirror-pro/BUILD_LOG.md`](pitchmirror-pro/BUILD_LOG.md) | Build history, fixes and verification evidence |
| [`docs/PitchMirror_Demo_Video_Brief.md`](docs/PitchMirror_Demo_Video_Brief.md) | Two-minute demo script and visual direction |
| [`docs/PitchMirror-Pro-Concept-Brief.md`](docs/PitchMirror-Pro-Concept-Brief.md) | Product concept and market context |

---

## Credits

- Built for **AppQuest 2.0** — Theme 2, Category 05, UN SDG 4 & 8.
- AppLink contract and tooling: **hSenid Mobile Solutions**.
- Carrier network: **Banglalink**, Bangladesh.
- On-device vision: **MediaPipe**.
- Optional AI: **OpenRouter** free models.
- UI direction derived from a Google Stitch design export, rebuilt as a working React app.

## License

No project license is currently included. Contact the repository owner before reusing or
redistributing the code.
