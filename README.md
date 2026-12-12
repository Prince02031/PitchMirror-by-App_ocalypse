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

```mermaid
flowchart LR
    subgraph Browser
        UI[React 19 SPA]
        CAM[Camera + mic]
        MP[MediaPipe Holistic]
        SPEECH[Web Speech API]
        IDB[(IndexedDB video)]
    end

    subgraph API["Express API (Railway)"]
        AUTH[JWT / Firebase auth]
        REPORTS[Reports and org access]
        BILL[Billing / CaaS]
        AI[OpenRouter optional]
        JOBS[Background jobs]
        DB[(SQLite)]
    end

    APPLINK[Banglalink AppLink]
    VERCEL[Vercel /api proxy]

    UI --> CAM --> MP
    UI --> SPEECH
    UI --> IDB
    UI -->|same-origin /api| VERCEL --> API
    API --> DB
    BILL --> APPLINK
    APPLINK -->|4 webhooks| API
    JOBS --> DB
```

![Architecture](pitchmirror-pro/docs/diagrams/architecture.png)

**Data boundaries**

- Individual video: IndexedDB only. The app does not upload it.
- Institution video: uploaded only after the learner shares a report. Stored on private server disk,
  streamed with authenticated HTTP Range requests.
- Mentor access: active cohort assignment + active report share. Revoking the share removes access.
- Admin access: aggregates and People, not raw learner reports or video.
- AppLink credentials: server-side only. Never in the client bundle.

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
