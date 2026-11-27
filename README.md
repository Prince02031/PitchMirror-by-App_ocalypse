<div align="center">

# PitchMirror Pro

**Bangladesh's privacy-first AI interview, viva and IELTS coach.**
Three distinct arenas · on-device vision · carrier-billed on Banglalink · video never leaves the browser.

[![React](https://img.shields.io/badge/React-19.3-61DAFB?logo=react&logoColor=black&style=flat-square)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?logo=typescript&logoColor=white&style=flat-square)](https://www.typescriptlang.org)
[![Node](https://img.shields.io/badge/Node-20%2B-339933?logo=node.js&logoColor=white&style=flat-square)](https://nodejs.org)
[![SQLite](https://img.shields.io/badge/SQLite-better--sqlite3-003B57?logo=sqlite&logoColor=white&style=flat-square)](https://sqlite.org)
[![AppLink](https://img.shields.io/badge/Banglalink-AppLink-F16724?style=flat-square)](https://dev.applink.com.bd)
[![AI cost](https://img.shields.io/badge/AI%20APIs-%240-success?style=flat-square)](#free-ai-stack)

Built for **AppQuest 2.0** · Theme 2: Human Potential, Health & Society · UN SDG 4 & 8

</div>

---

## What it is

Students in Bangladesh get polite "bhalo hoyeche" feedback instead of objective diagnostics.
International AI interview tools cost USD 15–49/month and need cards most students do not have.
Career centres and HR teams still screen spoken English by hand.

PitchMirror Pro fixes all three:

- **Three real arenas**, each with its own stages, timers, rubric and report — not one shared practice screen.
- **On-device vision** — MediaPipe Holistic runs at ~8 FPS in the browser. Webcam video is recorded
  into IndexedDB and never uploaded.
- **Free AI scoring** — browser Web Speech transcript + a deterministic rule engine.
  No paid AI API, no API key.
- **Carrier billing** — BDT 5 per report through AppLink CaaS, or BDT 15/week unlimited.
  No card, no bKash pin; the charge comes from the Banglalink airtime balance.

| Plan | Price | What you get |
|---|---|---|
| Pay per mock | **BDT 5.00** | One full report, replay, rewrite and follow-up drills |
| Weekly Prep Pass | **BDT 15.00 / 7 days** | Unlimited reports + trend history; STOP anytime |

---

## The three arenas

| Arena | Route | Run shape | Rubric |
|---|---|---|---|
| **Thesis Viva** | `/arena/thesis` | 5 committee questions: contribution → methodology → evidence → limitations → hostile probe (~5 min) | Argument 30 · Method 30 · Evidence 20 · Critical handling 20 |
| **Behavioural Interview** | `/arena/interview` | 3 competencies × (15 s think + 90 s answer): ownership, failure, conflict (~5 min) | STAR 30 · Ownership 20 · Impact 25 · Delivery 25 |
| **IELTS Speaking** | `/arena/ielts` | Part 1 (4 questions) → Part 2 (60 s prep + 120 s cue-card talk) → Part 3 (3 questions) (~7 min) | Fluency 25 · Lexis 25 · Grammar 25 · Pronunciation 25 |

Each arena has its own briefing, personas, timers, content bank, live cues and report sections.
The landing cards route to the right arena. `/practice` redirects to the last used arena.

### What the reports show

- Score dial + readiness index.
- **Rubric breakdown** with weights and evidence notes.
- **Question-by-question** scores.
- Transcript source and confidence (`measured` / `estimated`).
- Delivery: gaze, posture, gestures, WPM, pauses, fillers.
- IELTS: four estimated band bars, explicitly marked not official.
- Interview: STAR row and “I vs we”/impact evidence.
- Thesis: argument, method, evidence and critical-handling dimensions.
- Local video replay with clickable timeline pins.

---

## Free AI stack

No paid AI account is required.

| Job | Implementation | Cost |
|---|---|---|
| Transcript | Browser **Web Speech API** (Chrome / Edge) | $0 |
| Scoring | Deterministic rule engine (fillers, STAR, thesis markers, IELTS proxies) | $0 |
| Delivery | MediaPipe Holistic + WebAudio (pauses, pace, volume) | $0 |
| Examiner voice | Browser SpeechSynthesis (optional) | $0 |
| AI questions (job interview, IELTS) | OpenRouter free models with live fallback | $0 |
| Video | MediaRecorder → IndexedDB | $0 |

Optional free-tier providers (Groq/Gemini free) can refine scoring later; the app works without them.
Browser transcript is Chrome/Edge only; otherwise the report falls back to delivery metrics and
labels itself `estimated`.

### Optional: AI-generated questions (free)

Job interview and IELTS. Add a free OpenRouter key to `pitchmirror-pro/server/.env`:

```dotenv
OPENROUTER_API_KEY=sk-or-...
OPENROUTER_MODELS=nvidia/nemotron-3.5-super-vl:free,nvidia/nemotron-3.5-lightning:free,nvidia/nemotron-3-ultra-550b-a55b:free,google/gemma-4-31b-it:free
```

Restart the API. Both arenas then offer two sources:

- **Predefined set** — unchanged.
- **AI-generated set** — chat screen, questions only, no chat history stored, scoring stays local.
  - Job interview: give role/company/topics; free models write exactly three behavioural questions
    (ownership, failure, conflict) with 15 seconds of think time and 90 seconds per answer.
  - IELTS: give topics or test focus and pick Band 6/7/8; free models build 4 Part 1 questions,
    a cue card with 4 bullets, and 3 Part 3 discussion questions, using the official timings.

Without a key the AI option is disabled and the predefined flow still works.

The configured `OPENROUTER_MODELS` chain is a starting point, not a hard list. On each request the
server also asks OpenRouter `/api/v1/models` (cached 10 minutes) for every currently free
text model and appends them as fallbacks. If a model is retired or renamed, a live one still runs.

---

## Features

- Three mode-specific arenas with stage machines and auto-advance timers.
- Browser transcript with live STAR detection for interviews.
- IELTS cue card with a 1-minute note-taking screen; notes become read-only during the talk.
- Custom abstract overrides the first Thesis question.
- Real CaaS two-step unlock (`P1003` → OTP → charging notification), weekly pass with consent log.
- SQLite persistence: users, reports, transactions, cohorts, consent, SMS and webhook logs.
- All five AppLink webhooks: ack-first, dedupe keys, `applicationId` checks, password redaction.
- MO SMS: `STOP`/`UNSUB`/`OFF`, `PM TIPS`, `PM FEEDBACK <shareCode> <tip>`.
- Background jobs: charge reconciliation, 1-hour pre-viva SMS, subscription expiry.
- Judge simulator with a virtual handset and webhook inspector.

---

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI[React 19 SPA]
        CAM[Camera + Mic]
        MP[MediaPipe Holistic]
        ASR[Web Speech API]
        IDB[(IndexedDB video)]
    end

    subgraph Server["Express API (same origin)"]
        AUTH[JWT auth]
        ANA[Report storage]
        BILL[Billing / CaaS]
        HOOK[5 webhooks]
        JOBS[Reconcile · reminders · expiry]
        DB[(SQLite)]
    end

    UI --> CAM --> MP
    UI --> ASR
    UI --> IDB
    UI -->|HTTPS| AUTH
    UI -->|analyze| ANA --> DB
    UI -->|initiate / verify| BILL --> DB
    BILL -->|mock| SANDBOX[Sandbox ledger]
    BILL -->|live| APPLINK[Banglalink AppLink]
    APPLINK -->|charging · subscription · SMS · USSD| HOOK --> DB
    JOBS --> DB
```

---

## Tech stack

**Frontend** — React 19.3, Vite 8.4, TypeScript 7.0, Tailwind CSS 4.3, Zustand 5,
MediaPipe Tasks Vision 1.2.3, Chart.js 4.6, `idb` 8, Lucide icons.

**Backend** — Node 20+, Express 5.3, TypeScript 7, `tsx`, SQLite via better-sqlite3 13,
Zod 4, jsonwebtoken 9, cookie-parser.

**AI** — browser Web Speech API + rule engine (free). No paid provider wired.

---

## Quick start from zero

### Prerequisites

- Node.js **20 or newer** (developed on 24)
- npm 10+
- Chrome or Edge for the browser transcript and camera
- A webcam + microphone for video reports (mic-only mode available)

### 1. Clone and install

```bash
git clone https://github.com/Prince02031/PitchMirror-by-App_ocalypse.git
cd PitchMirror-by-App_ocalypse

cd pitchmirror-pro/server
npm install

cd ../client
npm install
```

### 2. Configure the API

```bash
cd ../server
cp .env.example .env        # Windows: Copy-Item .env.example .env
```

Edit `.env`:

```dotenv
PORT=4000
NODE_ENV=development
JWT_SECRET=replace_with_64_random_characters
APPLINK_APP_ID=APP_000001
APPLINK_PASSWORD=demo-only
APPLINK_MODE=mock
SIMULATOR_ENABLED=true
```

`APPLINK_MODE=mock` needs no carrier account and no external AI key. Leave the
`APPLINK_*_URL` variables commented out.

### 3. Run both processes

```bash
# terminal 1
cd pitchmirror-pro/server
npm run dev        # API on http://localhost:4000

# terminal 2
cd pitchmirror-pro/client
npm run dev        # UI on http://localhost:5173
```

Open **http://localhost:5173** in Chrome or Edge.
The client proxies `/api` and `/webhooks` to port 4000.

### 4. Build for production

```bash
cd pitchmirror-pro/client && npm run build     # static bundle in client/dist
cd ../server && npm run build                  # TypeScript output in server/dist
```

---

## First run walkthrough

1. **Pick an arena** — Thesis, Job, or IELTS from the landing cards.
2. **Start** — allow camera + mic for video, or choose *Use microphone only*.
3. **Run** — answer the stages; the timer auto-advances, or press *Next question*.
   IELTS Part 2 shows the cue card and a note area during preparation.
4. **Report** — free preview. At unlock, if the SIM is not bound yet, a one-time OTP binding
   appears inside the payment modal, then the sandbox CaaS OTP unlocks the report.
5. **Replay** — the local video is attached to the report; click timeline pins to jump.
6. **Progress** — start/stop the weekly pass, edit the target date, copy the share code.
7. **Simulator** — trigger OTP, CaaS debit, USSD, and inspect webhook payloads.

---

## Camera troubleshooting

The embedded in-app browser may deny camera access. Use real Chrome or Edge.

**Chrome**

1. Click the **camera/lock icon** left of the URL.
2. *Site settings* → Camera → **Allow**; Microphone → **Allow**.
3. Reload.

Or open `chrome://settings/content/camera`, remove `localhost:5173` from the blocked list,
reload, and allow the prompt.

**Edge** — `edge://settings/content/camera`, allow `localhost:5173`.

**Windows 11** — `Settings → Privacy & security → Camera`:
enable *Camera access*, *Let apps access your camera*, *Let desktop apps access your camera*.

**Other blockers**

- Close Zoom / Teams / Camera / OBS; only one app can hold the webcam.
- Open the laptop privacy shutter; check the camera function key.
- Camera requires `http://localhost` or `https://`. A LAN IP over HTTP fails.
- Use **Use microphone only** to continue without video; timers, transcript and delivery
  metrics still work, but no video is recorded.

---

## Video behaviour

- MediaRecorder records the camera stream at 30 FPS into **IndexedDB** (`pitchmirror-db`).
- The blob is attached to the report via `videoKey`.
- Replay works in the **same browser profile**; the server never receives the video.
- Reports fetched on another device have no video — by design.
- Clearing site data deletes local recordings.

---

## Configuration

All variables live in `pitchmirror-pro/server/.env`.

| Variable | Required | Example | Meaning |
|---|---|---|---|
| `PORT` | no | `4000` | API port |
| `NODE_ENV` | no | `development` | `production` makes the JWT cookie `Secure` |
| `JWT_SECRET` | **yes** | 64 random chars | Signs the httpOnly session cookie |
| `APPLINK_APP_ID` | **yes** | `APP_000001` | Applink provisioning id |
| `APPLINK_PASSWORD` | **yes** | `demo-only` | Applink API key |
| `APPLINK_MODE` | no | `mock` | `mock`, `simulator`, or `live` |
| `APPLINK_OTP_REQUEST_URL` | live only | `https://api.applink.com.bd/otp/request` | One URL per provisioned service |
| `APPLINK_OTP_VERIFY_URL` | live only | `…/otp/verify` | |
| `APPLINK_SMS_SEND_URL` | live only | `…/sms/send` | |
| `APPLINK_USSD_SEND_URL` | live only | `…/ussd/send` | |
| `APPLINK_SUBSCRIPTION_SEND_URL` | live only | `…/subscription/send` | |
| `APPLINK_CAAS_DEBIT_URL` | live only | `…/caas/direct/debit` | Must be paired with verify |
| `APPLINK_CAAS_OTP_VERIFY_URL` | live only | `…/caas/otp/verify` | |
| `APPLINK_SUBSCRIPTION_CHARGING_INFO_URL` | optional | `…/getSubscriberChargingInfo` | Nightly reconciliation |
| `APPLINK_CAAS_BALANCE_URL` | optional | `…/caas/get/balance` | Confirm provisioning first |
| `SIMULATOR_ENABLED` | no | `true` | Judge simulator routes |
| `DB_PATH` | no | `data/pitchmirror.db` | SQLite file |
| `OPENROUTER_API_KEY` | optional | `sk-or-...` | Enables AI-generated job-interview and IELTS questions |
| `OPENROUTER_MODELS` | optional | `nvidia/nemotron-3.5-super-vl:free,...` | Ordered free-model fallback chain |

Startup refuses to boot with missing credentials or with only one CaaS URL set.

---

## AppLink integration

Every response is HTTP 200; the outcome is `statusCode`. `P1003` means the OTP was sent —
nothing has been charged.

### Flow

```
POST /caas/direct/debit   → P1003 + requestCorrelator (persist both)
subscriber enters OTP
POST /caas/otp/verify     → referenceNo = correlator, sourceAddress
charging notification     → paidAmount + balanceDue settle the ledger
```

- `externalTrxId` is persisted before the debit.
- A failed verification re-prompts the same correlator; generation is never re-run.
- `E1337` is resolved from the notification, never with a new id.
- Partial payment (`balanceDue ≠ 0`) never unlocks.

### Status codes handled

`S1000` success · `P1003` pending · `E1303` IP not provisioned · `E1313` auth ·
`E1309` service not provisioned · `E1326` balance · `E1337` duplicate ·
`E1343` whitelist · `E1850/51/55` OTP · `E1601/02/03` transient.

### Webhooks

| Path | Dedupe key |
|---|---|
| `POST /api/applink/sms/receive` | `requestId` |
| `POST /api/applink/sms/report` | `requestId` + status |
| `POST /api/applink/ussd/receive` | `requestId` |
| `POST /api/applink/subscription/notify` | `subscriberId` + `status` + `timeStamp` |
| `POST /api/applink/caas/charging-notification` | `externalTrxId` + `statusCode` |

All return `200 {"statusCode":"S1000","statusDetail":"Success"}` even for malformed,
wrong-app or duplicate payloads. Subscriber notification passwords are redacted before logging.

---

## API surface

```
POST /api/auth/otp/request | /verify | /logout
POST /api/sessions/analyze
GET  /api/reports | /api/reports/:id
POST /api/sessions/:id/schedule
GET  /api/mentor-feedback | /api/webhooks/logs | /api/sms/logs
POST /api/billing/caas/initiate | /verify
GET  /api/billing/sub/status
POST /api/billing/sub/start | /stop
POST /api/sms/send | /cheat-sheet
GET|POST /api/cohorts
POST /api/cohorts/:id/invite
GET  /api/cohorts/:id/leaderboard
POST /api/simulator/charge
POST /api/applink/*  (five webhooks)
GET  /api/health
```

---

## Project structure

```
pitchmirror-pro/
├── client/
│   ├── public/models/holistic_landmarker.task
│   ├── public/wasm/                     # MediaPipe runtime
│   └── src/
│       ├── components/                  # AppShell, UI primitives
│       ├── lib/
│       │   ├── arenas.ts                # stage + rubric content for 3 arenas
│       │   ├── rules.ts                 # free rule-based scoring
│       │   ├── speech.ts                # Web Speech wrapper
│       │   ├── vision.ts                # MediaPipe tracker
│       │   ├── recorder.ts              # MediaRecorder + IndexedDB
│       │   ├── analysis.ts              # legacy report builder
│       │   ├── api.ts store.ts router.ts format.ts
│       └── screens/                     # ArenaRunner, Report, Progress, Cohorts, Simulator
├── server/
│   ├── .env.example
│   └── src/
│       ├── applink/client.ts            # typed Applink client + guards
│       ├── db/index.ts                  # 13-table SQLite schema
│       ├── routes/ webhooks/ jobs.ts
│       ├── config.ts auth.ts charge.ts analysis.ts
│       └── data/pitchmirror.db
├── docs/
│   ├── pitchmirror-architecture-corrected.md
│   └── PitchMirror_Pro_Architecture_Corrected_v2.docx
├── BUILD_LOG.md
├── AGENTS.md
└── README.md
```

---

## Testing

```bash
# client
cd pitchmirror-pro/client
npm run typecheck
npm run build

# server
cd ../server
npm run typecheck
npm run build
```

Verified in this build:

- Thesis arena: brief → 5 stages → persisted report with rubric + per-question scores.
- Interview arena: STAR chips, 3 competencies → report with STAR row.
- IELTS arena: Part 1 → cue card prep with notes → read-only notes during talk → Part 3 →
  estimated band report; 25 s auto-advance verified.
- Custom abstract replaces the first thesis question.
- Camera denial path shows specific guidance and a mic-only fallback.
- Video replay tested with a real WebM blob in IndexedDB (`readyState 4`, blob URL).
- AppLink callback suite: 16/16 (valid, SMPTE spellings, partial, malformed, duplicates).
- Applink skill contract suite: 112/112.
- Secret scan: 0 hits.

---

## Deployment

Single small VPS with Caddy, Node, SQLite and cron. This gives a static egress IP,
same-origin cookies, persistent storage and always-on reminders.

```
pitchmirror.example.com {
    handle /api/*      { reverse_proxy 127.0.0.1:4000 }
    handle /webhooks/* { reverse_proxy 127.0.0.1:4000 }
    handle             { root * /srv/pitchmirror/client/dist; try_files {path} /index.html; file_server }
}
```

Production: `APPLINK_MODE=live`, credentials in the host secret manager, HTTPS with a complete
chain, five callback URLs registered, and the egress IP added to *Allowed Host Addresses*.
Never disable TLS verification; supply the intermediate CA instead.

---

## Limitations & roadmap

- Browser transcript requires Chrome/Edge; without it reports use delivery metrics only.
- IELTS pronunciation is a rhythm/pace estimate, never a phoneme score.
- Live AppLink mode is untested because it needs real provisioning.
- Video stays in the browser; server reports do not carry it.
- No unit-test suite yet — typecheck/build plus scripted and manual e2e.
- Demo seed data ships in `localStorage` and SQLite; clear both for a pristine start.

Roadmap: optional Groq/Gemini free-tier refinement · Vitest/Supertest · Redis USSD/queue ·
Caddy deploy script · cohort aggregation from real reports.

---

## Documentation

- [pitchmirror-pro/README.md](pitchmirror-pro/README.md) — project-level guide.
- [pitchmirror-pro/BUILD_LOG.md](pitchmirror-pro/BUILD_LOG.md) — fixes, audit, verification.
- [docs/pitchmirror-architecture-corrected.md](docs/pitchmirror-architecture-corrected.md) —
  corrected architecture from the original PDF.
- [docs/PitchMirror_Pro_Architecture_Corrected_v2.docx](docs/PitchMirror_Pro_Architecture_Corrected_v2.docx) —
  Word version.

---

## Credits

- Built for **AppQuest 2.0** (Theme 2, Category 05, UN SDG 4 & 8).
- Applink contract and tooling: **hSenid Mobile Solutions** —
  [Applink-as-a-Skill](https://github.com/hSenidMobileCPaaS/Applink-as-a-Skill).
- Carrier network: **Banglalink**, Bangladesh.
- UI direction derived from a Stitch design export, rebuilt as React.
- Applink skill in `.agents/` is a proprietary third-party package with its own licence.
