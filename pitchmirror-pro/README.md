<div align="center">

# PitchMirror

**Speak with poise. Get honest feedback.**

Bangladesh's privacy-first AI interview and IELTS speaking coach —
carrier-billed on Banglalink for individuals, with institution workspaces and
private mentor review for teams.

[![React](https://img.shields.io/badge/React-19.3-61DAFB?logo=react&logoColor=black&style=flat-square)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?logo=typescript&logoColor=white&style=flat-square)](https://www.typescriptlang.org)
[![Node](https://img.shields.io/badge/Node-22.5%2B-339933?logo=node.js&logoColor=white&style=flat-square)](https://nodejs.org)
[![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003B57?logo=sqlite&logoColor=white&style=flat-square)](https://sqlite.org)
[![AppLink](https://img.shields.io/badge/Banglalink-AppLink-F16724?style=flat-square)](https://dev.applink.com.bd)
[![BDT](https://img.shields.io/badge/currency-BDT-F16724?style=flat-square)](#pricing)

Built for **AppQuest 2.0** · Theme 2: Human Potential, Health & Society · UN SDG 4 & 8

</div>

---

## Table of contents

- [What it is](#what-it-is)
- [The two arenas](#the-two-arenas)
- [Features](#features)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Quick start](#quick-start)
- [Demo walkthrough](#demo-walkthrough)
- [Camera troubleshooting](#camera-troubleshooting)
- [Configuration](#configuration)
- [AppLink integration](#applink-integration)
- [Project structure](#project-structure)
- [Scripts](#scripts)
- [Testing](#testing)
- [Deployment](#deployment)
- [Limitations & roadmap](#limitations--roadmap)
- [Credits](#credits)

---

## What it is

Students in Bangladesh get polite "bhalo hoyeche" feedback instead of objective diagnostics.
International AI interview tools cost USD 15–49/month and need cards most students do not have.
Career centres and HR teams still screen spoken English by hand.

PitchMirror fixes all three:

- **On-device vision** — MediaPipe Holistic runs in the browser at ~8 FPS. Webcam video is
  recorded into IndexedDB; it is uploaded only when an institution learner chooses to share a
  report with an assigned mentor. Only a compact audio clip and vision telemetry are analysed.
- **Objective report** — readiness score, gaze/posture, WPM, filler estimates, pause timeline,
  a polished rewrite, and two likely follow-up questions.
- **Carrier billing** — BDT 5 per report through AppLink CaaS, or BDT 15/week unlimited.
  No card, no bKash pin; the charge comes from the Banglalink airtime balance.

| Segment | Price | Channel |
|---|---|---|
| University students / fresh grads | BDT 5 per report | CaaS |
| IELTS candidates | BDT 15 / week | Subscription |
| Career centres / institutes | BDT 5,000–15,000 / month | Institution workspace + mentor review |
| Campus hiring / BPO | Pay per candidate | SIM-verified shortlist |

### Pricing

| Plan | Price | What you get |
|---|---|---|
| Pay per mock | **BDT 5.00** | One full report, replay, rewrite and follow-up drills |
| Weekly Prep Pass | **BDT 15.00 / 7 days** | Unlimited reports + trend history; STOP anytime |

---

## The two arenas

| Arena | Route | Run shape | Rubric |
|---|---|---|---|
| **Behavioural Interview** | `/arena/interview` | 3 competencies × (15 s think + 90 s answer) | STAR 30 · Ownership 20 · Impact 25 · Delivery 25 |
| **IELTS Speaking** | `/arena/ielts` | Part 1 (4 questions) → Part 2 (60 s prep + 120 s talk) → Part 3 (3 questions) | Fluency 25 · Lexis 25 · Grammar 25 · Pronunciation 25 |

Each arena has its own briefing, personas, timers, content bank, live cues and report sections.
Landing cards route to the correct arena; `/practice` redirects to the last used arena.
Reports add a rubric breakdown, per-question scores, transcript source and confidence level.

---

## Features

- **Two distinct arenas** — Behavioural Interview (3 competencies, STAR, think time), IELTS Speaking (full Part 1 → cue card → Part 3). Different stages, timers, prompts, rubrics and reports — not one shared practice screen.
- **Two sources for Job and IELTS arenas** — predefined set (default) or free AI-generated questions via OpenRouter with a fallback chain. Fallbacks are refreshed at runtime from OpenRouter's live free-model list, so a retired model ID never breaks the flow. AI questions are optional; scoring keeps a deterministic fallback; no chat history saved. AI generation and evaluation allow guest access with a long-lived guest cookie and per-cookie/per-IP rate limits; billing and server-side report persistence still require a verified Banglalink session.
- **Banglish-aware filler detection** — fixed English mode with three Bangla fillers: `mane`, `ashole` and `aita`. English speech stays English; only those three words appear in Bangla script (`মানে`, `আসলে`, `এইটা`). Common recogniser aliases such as `Money` and `Ada` are corrected only in filler-heavy phrases. `actually` remains an English filler and is never mapped to `ashole`. No speech-profile selector.
- **Per-answer AI STAR review** — each interview answer is scored independently as soon as it ends, while the next question prepares. Missing beats, a short rewrite, and a full polished spoken rewrite appear on the report. IELTS runs get a standalone polished rewrite and content review; off-topic, repetitive, or too-short answers are capped. The rule engine scores STAR when AI is unavailable. Polished rewrites fall back to a deterministic cleanup of the transcript when the model is unavailable or returns nothing usable.
- **Two-key AI setup** — `OPENROUTER_API_KEY` handles question generation; the optional `OPENROUTER_EVAL_API_KEY` handles STAR review and polishing, so the two features do not consume one free-model quota.
- **Free AI stack** — browser Web Speech API for the transcript (Chrome/Edge), a deterministic rule engine for scoring, and MediaPipe/WebAudio for delivery. No paid AI API required.
- **Real on-device analysis** — `getUserMedia` + MediaPipe HolisticLandmarker
  (478 face, 33 pose, 2×21 hand landmarks), 3-second calibration, gaze/posture/gesture
  events, WebAudio RMS for WPM and pause detection.
- **Local video** — MediaRecorder (MIME feature-detected) writes to IndexedDB; the report
  screen replays it with clickable timeline pins. Institution learners can share the report
  and a private server copy of the video with assigned mentors.
- **Server-side persistence** — SQLite stores users, sessions, reports, transactions,
  orgs, invites, shared reports, consent, SMS and webhook logs.
- **Two-step CaaS** — debit inserts the ledger row before the call, returns `P1003` and a
  31-digit `requestCorrelator`; verification never restarts generation; settlement happens
  only on the charging notification, comparing `paidAmount` and `balanceDue`.
- **Weekly subscription** — disclosure recorded in `consent_log`, BDT 15 = 1500 poisha,
  one-step STOP, mirror updated from the subscriber notification.
- **All four webhooks** — acknowledge `200 S1000` first, verify `applicationId` where
  present, dedupe on the documented keys, normalise SMPP delivery statuses.
- **MO SMS commands** — `STOP` / `UNSUB` / `OFF` opt-out, `PM TIPS`, and
  `PM FEEDBACK <shareCode> <tip>` stored as SMS mentor feedback. The Progress tip card is
  hidden in the current minimal UI; inbound rows are still stored server-side.
- **Background jobs** — 5-minute charge reconciliation (never re-debits), 1-hour pre-interview
  SMS reminder, subscription expiry, dedupe cleanup.
- **Judge simulator** — sandbox charges settle in a separate ledger (`simulated = 1`) and
  never touch real money. The MO composer posts a carrier-shaped SMS payload to
  `/api/applink/sms/receive`, so `PM FEEDBACK`, `PM TIPS`, and `STOP` exercise the real handler.
- **Institution mode** — one role-based app with admins, mentors and learners. The landing page
  opens with a workspace chooser; **For myself** reveals the arena cards and app nav.
  **For institution** is chromeless: sign in with Google, an email link or phone OTP, create an institution,
  generate one-use learner/mentor invite links, and see stat tiles plus People. One default cohort
  is handled automatically. Mentors see shared reports and can open the full report:
  transcript, metrics, STAR, IELTS review, feedback and video. Learners choose when to share
  and can revoke access. Video is private server disk with authenticated HTTP Range streaming,
  a 150 MB limit and automatic expiry after 90 days (configurable).

---

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI[React 19 SPA]
        CAM[Camera + Mic]
        MP[MediaPipe Holistic]
        IDB[(IndexedDB video)]
    end

    subgraph Server["Express API (same origin)"]
        AUTH[JWT auth]
        ANA[Report engine]
        BILL[Billing / CaaS]
        HOOK[4 webhooks]
        JOBS[Jobs: reconcile · reminders · expiry]
        DB[(SQLite)]
    end

    UI --> CAM --> MP
    UI --> IDB
    UI -->|HTTPS| AUTH
    UI -->|analyze| ANA --> DB
    UI -->|initiate / verify| BILL --> DB
    BILL -->|mock| SANDBOX[Sandbox ledger]
    BILL -->|live| APPLINK[Banglalink AppLink]
    APPLINK -->|charging + subscription + SMS| HOOK --> DB
    JOBS --> DB
    UI -.optional.-> GEMINI[Gemini API]
```

Diagrams from the design document:

| Three-tier architecture | CaaS flow |
|---|---|
| ![Architecture](docs/diagrams/architecture.png) | ![CaaS flow](docs/diagrams/caas-flow.png) |

---

## Tech stack

**Frontend**

| Layer | Choice |
|---|---|
| UI | React 19.3, Vite 8.4, TypeScript 7.0 |
| Styling | Tailwind CSS 4.3, Lucide icons |
| State | Zustand 5 (persisted) |
| Vision | `@mediapipe/tasks-vision` 1.2.3 + local wasm/model |
| Charts | Chart.js 4.6 + react-chartjs-2 |
| Local media | MediaRecorder, Web Audio, `idb` 8 |

**Backend**

| Layer | Choice |
|---|---|
| Server | Node 22.5+, Express 5.3, TypeScript 7, `tsx` |
| Database | SQLite via Node.js built-in `node:sqlite` (WAL) |
| Validation | Zod 4 |
| Auth | jsonwebtoken 9 + httpOnly cookie |
| Jobs | setInterval workers (reconcile, reminders, expiry) |
| AI (optional) | `@google/genai` 3.6 — not wired yet; analysis runs locally/server-side |

---

## Quick start

### Prerequisites

- Node.js **22.5 or newer** (`node:sqlite` is built in; developed on 24)
- npm 10+
- A modern browser with camera/mic (Chrome or Edge recommended; Safari records `audio/mp4`)

### 1. Install

```bash
cd pitchmirror-pro

cd server
npm install

cd ../client
npm install
```

### 2. Configure the server

```bash
cd ../server
cp .env.example .env        # Windows: Copy-Item .env.example .env
```

Open `.env` and set at minimum:

```dotenv
APPLINK_APP_ID=APP_000001
APPLINK_PASSWORD=demo-only
JWT_SECRET=replace_with_64_random_characters
APPLINK_MODE=mock
```

`APPLINK_MODE=mock` is the default. It needs no Applink account and makes no network call
to Banglalink. Leave the `APPLINK_*_URL` variables commented out unless you have real
provisioning.

For institution login, also copy `client/.env.example` to `client/.env` and fill the
`VITE_FIREBASE_*` values. See [Firebase institution login](#firebase-institution-login).

### 3. Run both processes

```bash
# terminal 1
cd server
npm run dev        # API on http://localhost:4000

# terminal 2
cd client
npm run dev        # UI on http://localhost:5173
```

Open **http://localhost:5173**. The client proxies `/api` and `/webhooks` to port 4000.

### 4. One-command production build

```bash
cd client && npm run build      # static bundle in client/dist
cd ../server && npm run build   # TypeScript output in server/dist
```

---

## Demo walkthrough

1. **Choose a workspace** — **For myself** or **For institution**. The app nav is hidden on
   the chooser and inside the institution workspace.
2. **Pick an arena** — Job Interview or IELTS Speaking from the personal landing cards.
3. **Start** — allow camera + mic for video, or choose *Use microphone only*.
4. **Run** — answer each stage; the timer auto-advances, or press *Next question*.
   IELTS Part 2 shows a cue card and notes during the preparation minute.
5. **Report** — free preview. At unlock, if the SIM is not bound, a one-time OTP binding appears
   inside the payment modal, then the CaaS OTP unlocks the report (or choose the weekly pass).
6. **Replay** — local video is attached to the report; click timeline pins to jump.
7. **Progress** — start/stop the weekly pass and edit the interview target date.
8. **Institution** - sign in with Google, email link or phone OTP, create an institution, generate a
   one-use learner or mentor link, and share it. Learners practise and share a report; mentors
   review it in **Shared reports** and leave feedback.
9. **Simulator** — trigger OTP SMS, a CaaS debit, send an MO SMS into the inbound webhook,
   and inspect webhook payloads. Hidden when `APPLINK_MODE=live`.

> Everything above works without a carrier account. Real Applink traffic requires
> `APPLINK_MODE=live`, live credentials and a static egress IP.

---

## Camera troubleshooting

The embedded in-app browser may deny camera access. Use real Chrome or Edge at
`http://localhost:5173`.

**Chrome**

1. Click the camera/lock icon left of the URL.
2. *Site settings* → Camera → **Allow**; Microphone → **Allow**.
3. Reload and accept the prompt.

Or open `chrome://settings/content/camera`, remove `localhost:5173` from the blocked list,
reload, and allow. Edge: `edge://settings/content/camera`.

**Windows 11** — `Settings → Privacy & security → Camera`: enable *Camera access*,
*Let apps access your camera*, and *Let desktop apps access your camera*.

**Other blockers** — close Zoom/Teams/Camera/OBS; open the laptop privacy shutter; camera needs
`http://localhost` or `https://` (a LAN IP over HTTP fails). Use **Use microphone only** to
continue without video: timers, transcript and delivery metrics still work.

Video stays in IndexedDB on the same browser profile for individual reports. When an
institution learner shares a report with an assigned mentor, a private server copy is uploaded
and mentors can stream it until access is revoked or the video expires.

---

## Configuration

All server variables live in `server/.env`. Firebase web config lives in `client/.env`.

| Variable | Required | Example | Meaning |
|---|---|---|---|
| `PORT` | no | `4000` | API port |
| `NODE_ENV` | no | `development` | `production` adds `Secure` to the JWT cookie |
| `JWT_SECRET` | **yes** | 64 random chars | Signs the httpOnly session cookie |
| `APPLINK_APP_ID` | **yes** | `APP_000001` | From Applink provisioning |
| `APPLINK_PASSWORD` | **yes** | `demo-only` | API key emailed on approval |
| `APPLINK_MODE` | no | `mock` | `mock`, `simulator`, or `live` |
| `APPLINK_OTP_REQUEST_URL` | live only | `https://api.applink.com.bd/otp/request` | Per-service endpoint |
| `APPLINK_OTP_VERIFY_URL` | live only | `…/otp/verify` | |
| `APPLINK_SMS_SEND_URL` | live only | `…/sms/send` | |
| `APPLINK_SUBSCRIPTION_SEND_URL` | live only | `…/subscription/send` | |
| `APPLINK_SUBSCRIPTION_QUERY_BASE_URL` | optional | `…/subscription/query-base` | |
| `APPLINK_SUBSCRIPTION_CHARGING_INFO_URL` | optional | `…/subscription/getSubscriberChargingInfo` | Used by reconciliation only |
| `APPLINK_CAAS_DEBIT_URL` | live only | `…/caas/direct/debit` | Must be paired with verify |
| `APPLINK_CAAS_OTP_VERIFY_URL` | live only | `…/caas/otp/verify` | |
| `APPLINK_CAAS_BALANCE_URL` | optional | `…/caas/get/balance` | Confirm provisioning first |
| `SIMULATOR_ENABLED` | no | `true` | Enables judge simulator routes in mock/simulator mode; always off in `live` |
| `FIREBASE_PROJECT_ID` | optional | `pitchmirror-prod` | Verifies Firebase ID tokens for institution staff |
| `VIDEO_DIR` | no | `server/data/videos` | Private disk root for shared report video |
| `VIDEO_RETENTION_DAYS` | no | `90` | Deletes shared video after this many days |
| `DB_PATH` | no | `data/pitchmirror.db` | SQLite file |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | no | — | Reserved; local analysis is used today |
| `OPENROUTER_API_KEY` | optional | `sk-or-...` | Enables AI question generation |
| `OPENROUTER_EVAL_API_KEY` | optional | `sk-or-...` | Separate free key for STAR evaluation and polished rewrite |
| `OPENROUTER_MODELS` | optional | `nvidia/nemotron-3.5-super-vl:free,...` | Ordered free-model fallback chain |

Startup refuses to boot with missing credentials or with only one of the two CaaS URLs.

### Firebase institution login

1. Create a Firebase project and add a web app.
2. Enable **Google** and **Email link (passwordless sign-in)** providers.
3. Add `localhost` and the production domain to **Authentication → Settings → Authorized domains**.
4. Put the web config in `client/.env`:
   ```text
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_APP_ID=...
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   ```
5. Put the same project id in `server/.env` as `FIREBASE_PROJECT_ID`.
6. Restart both dev servers.

The institution sign-in card shows Google and email-link options when configured, plus phone OTP
as a fallback. Without Firebase config, phone OTP still works. Firebase users get a
`firebase:<uid>` placeholder in the phone column; member lists show their email instead.

---

## AppLink integration

Production host: `https://api.applink.com.bd`. Every response is HTTP 200; the outcome is
the `statusCode` field. `P1003` means the OTP was sent — **nothing has been charged**.

### Endpoints used

| Flow | Call |
|---|---|
| SIM binding | `POST /otp/request`, `POST /otp/verify` |
| SMS | `POST /sms/send` (`destinationAddresses` is an array) |
| Subscription | `POST /subscription/send` (`action:"1"` / `"0"`), `getSubscriberChargingInfo` for nightly reconciliation |
| CaaS charge | `POST /caas/direct/debit` → `P1003` + `requestCorrelator` |
| CaaS verify | `POST /caas/otp/verify` (`referenceNo` = correlator, `sourceAddress`) |
| Settlement | charging-notification webhook (`paidAmount`, `balanceDue`, `TotalAmount`) |

### Status codes the code branches on

| Code | Meaning | Behaviour |
|---|---|---|
| `S1000` | Success | Proceed |
| `P1003` | OTP dispatched, not charged | Keep the ledger row open |
| `E1303` | Source IP not provisioned | Add the real egress IP in the portal |
| `E1313` | Authentication failed | Check credentials (not an IP issue) |
| `E1309` | Service not provisioned | Portal fix |
| `E1326` | Insufficient balance | Tell the user, do not loop |
| `E1337` | Duplicate request | Settle from the notification; never re-roll `externalTrxId` |
| `E1343` | MSISDN not whitelisted | Limited Production test number missing |
| `E1850` / `E1851` / `E1855` | Bad / expired OTP / wrong reference | Re-prompt the same correlator, abandon, or fix the identifier |

### Webhooks

| Path | Dedupe key |
|---|---|
| `POST /api/applink/sms/receive` | `requestId` |
| `POST /api/applink/sms/report` | `requestId` + normalised `deliveryStatus` |
| `POST /api/applink/subscription/notify` | `subscriberId` + `status` + `timeStamp` |
| `POST /api/applink/caas/charging-notification` | `externalTrxId` + `statusCode` |

All four return `200 {"statusCode":"S1000","statusDetail":"Success"}` even for malformed,
wrong-application or duplicate payloads. The subscriber notification carries the API
password; it is masked before it can reach a log.

---

## Project structure

```
pitchmirror-pro/
├── client/                       # React 19 + Vite SPA
│   ├── .env.example              # Firebase web config
│   ├── public/
│   │   ├── models/holistic_landmarker.task
│   │   └── wasm/                 # MediaPipe wasm runtime
│   └── src/
│       ├── components/           # AppShell, UI primitives
│       ├── lib/                  # api, firebase, store, arenas, rules, speech, vision, recorder
│       └── screens/              # ArenaRunner, Landing, OrgScreen, Report, Progress, Simulator
├── server/                       # Express + TypeScript + SQLite
│   ├── .env.example
│   ├── data/                     # SQLite + private shared video (gitignored)
│   └── src/
│       ├── applink/client.ts     # single post() + contract guards
│       ├── db/index.ts           # schema, seeds, helpers
│       ├── routes/               # auth, sessions, orgs, video, billing, sms, cohorts, simulator
│       ├── webhooks/applink.ts   # four callbacks
│       ├── orgAccess.ts          # owner/mentor/admin authorization
│       └── config.ts auth.ts analysis.ts charge.ts jobs.ts index.ts
├── docs/
│   ├── B2B_BUILD_CONTEXT.md      # continuity notes for institution work
│   └── diagrams/                 # architecture + CaaS flow figures
├── BUILD_LOG.md                  # full build history, fixes, verification
├── AGENTS.md                     # Applink rules for coding agents
└── README.md
```

The corrected architecture (Markdown + Word) lives in the repository root under `../docs/`.

---

## Scripts

**Client**

| Command | Does |
|---|---|
| `npm run dev` | Vite dev server on 5173 |
| `npm run build` | Typecheck + production bundle |
| `npm run preview` | Serve the built bundle |
| `npm run typecheck` | `tsc --noEmit` |

**Server**

| Command | Does |
|---|---|
| `npm run dev` | `tsx watch` on 4000 |
| `npm start` | Run once with `tsx` |
| `npm run build` | Compile to `dist/` |
| `npm run typecheck` | `tsc --noEmit` |

---

## Testing

The application has typecheck/build gates and manual end-to-end coverage:

```bash
# typecheck + build
cd client && npm run build
cd ../server && npm run typecheck && npm run build
```

The Applink contract ships its own suite (separate skill package):

```bash
cd ../.agents/skills/applink
npm run check                 # 112 tests: catalog, curl reference, packaging, secrets
```

Callback handlers are exercised with the skill's torture script:

```bash
bash ../.agents/skills/applink/scripts/test-callbacks.sh http://localhost:4000
# 16 cases: valid, SMPP spelling, partial payment, malformed, empty, wrong app,
# missing fields, oversized, duplicate
```

Verified behaviours: two arena flows (interview STAR, IELTS parts with cue-card
notes) → persisted report with rubric and per-question scores; auto-advance timers;
camera denial with mic-only fallback; local video replay from IndexedDB; CaaS unlock; partial
payments never unlock; `PM TIPS`, `STOP`, and `PM FEEDBACK <shareCode>` over MO SMS; subscription
start/stop with consent evidence; institution create → one-use invite link → join → report share
→ mentor full report/video → feedback → revoke; legacy cohort create/invite/leaderboard.

> No unit-test suite exists for the app yet — adding Vitest + Supertest is the next step.

---

## Deployment

Recommended topology: **one small VPS** with Caddy, Node, SQLite and cron. It solves the
four production blockers at once:

- static egress IP required by Applink (`E1303` otherwise),
- same-origin cookies (no third-party cookie blocking),
- persistent SQLite disk,
- always-on cron for reminders and reconciliation.

```
pitchmirror.example.com {
    handle /api/*      { reverse_proxy 127.0.0.1:4000 }
    handle /webhooks/* { reverse_proxy 127.0.0.1:4000 }
    handle             { root * /srv/pitchmirror/client/dist; try_files {path} /index.html; file_server }
}
```

Production checklist: `APPLINK_MODE=live`, real credentials in the host secret manager,
HTTPS with a complete certificate chain (never disable TLS verification), the four callback
URLs registered in the Applink portal, the egress IP added to *Allowed Host Addresses*,
`FIREBASE_PROJECT_ID` plus the client Firebase config for institution login, and a persistent
`VIDEO_DIR` alongside the SQLite file.

---

## Limitations & roadmap

- **Gemini is optional.** Scoring runs free: browser Web Speech transcript + deterministic rule engine. When `OPENROUTER_API_KEY` is set, interview answers get optional per-answer STAR review; the rule score remains the fallback.
- **Browser transcript** needs Chrome or Edge; Safari/Firefox fall back to delivery-only metrics.
- **Live Applink mode is untested** because it needs real provisioning. The code paths exist
  and follow the published contract.
- **Video is local by default.** Individual reports keep video in the browser. Institution
  learners upload a private server copy only when they share a report with a mentor.
- **Institution login supports Firebase.** Google and email-link sign-in are active when the
  Firebase config is set. Phone OTP remains available as a fallback. Email-link tokens are verified
  on the server before a session is issued.
- **Seat plans are manual and hidden.** Seats and billing email stay in the backend; the
  minimal institution UI does not expose plan editing.
- **Invite links are one-use.** Each learner or mentor needs a fresh link. Links expire after
  14 days.
- **SMS mentor-tip card is hidden.** `PM FEEDBACK <shareCode> <message>` is still stored in
  `mentor_feedback`; the Progress card was removed in the current minimal UI.
- **Demo seed data** (3 reports, 1 cohort, 5 candidates) is included. Clear `localStorage`
  and `server/data/pitchmirror.db` for a pristine start.
- **No app test suite yet** — typecheck/build plus manual and scripted e2e only.

Roadmap: R2/S3 storage adapter · Vitest/Supertest · Redis-backed
queue store · Caddy/VPS deployment script · real cohort leaderboard aggregation from reports.

---

## Credits

- Built for **AppQuest 2.0** (Theme 2, Category 05, UN SDG 4 & 8).
- Applink contract and tooling: **hSenid Mobile Solutions** —
  [Applink-as-a-Skill](https://github.com/hSenidMobileCPaaS/Applink-as-a-Skill).
- Carrier network: **Banglalink**, Bangladesh.
- UI direction derived from a Google Stitch design export, rebuilt as a working React app.
- Full engineering history: [BUILD_LOG.md](BUILD_LOG.md).
