<div align="center">

# PitchMirror Pro

**Speak with poise. Get honest feedback.**

Bangladesh's privacy-first AI interview, thesis-viva and IELTS speaking coach —
carrier-billed on Banglalink, with video that never leaves your device.

[![React](https://img.shields.io/badge/React-19.3-61DAFB?logo=react&logoColor=black&style=flat-square)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?logo=typescript&logoColor=white&style=flat-square)](https://www.typescriptlang.org)
[![Node](https://img.shields.io/badge/Node-20%2B-339933?logo=node.js&logoColor=white&style=flat-square)](https://nodejs.org)
[![SQLite](https://img.shields.io/badge/SQLite-better--sqlite3-003B57?logo=sqlite&logoColor=white&style=flat-square)](https://sqlite.org)
[![AppLink](https://img.shields.io/badge/Banglalink-AppLink-F16724?style=flat-square)](https://dev.applink.com.bd)
[![BDT](https://img.shields.io/badge/currency-BDT-F16724?style=flat-square)](#pricing)

Built for **AppQuest 2.0** · Theme 2: Human Potential, Health & Society · UN SDG 4 & 8

</div>

---

## Table of contents

- [What it is](#what-it-is)
- [Screens](#screens)
- [Features](#features)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Quick start](#quick-start)
- [Demo walkthrough](#demo-walkthrough)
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

PitchMirror Pro fixes all three:

- **On-device vision** — MediaPipe Holistic runs in the browser at ~8 FPS. Webcam video is
  recorded into IndexedDB and never uploaded. Only a compact audio clip and vision telemetry
  are analysed.
- **Objective report** — readiness score, gaze/posture, WPM, filler estimates, pause timeline,
  a polished rewrite, and two likely follow-up questions.
- **Carrier billing** — BDT 5 per report through AppLink CaaS, or BDT 15/week unlimited.
  No card, no bKash pin; the charge comes from the Banglalink airtime balance.

| Segment | Price | Channel |
|---|---|---|
| University students / fresh grads | BDT 5 per report | CaaS |
| IELTS candidates | BDT 15 / week | Subscription |
| Career centres / institutes | BDT 5,000–15,000 / month | B2B2C cohort dashboard |
| Campus hiring / BPO | Pay per candidate | SIM-verified shortlist |

### Pricing

| Plan | Price | What you get |
|---|---|---|
| Pay per mock | **BDT 5.00** | One full report, replay, rewrite and follow-up drills |
| Weekly Prep Pass | **BDT 15.00 / 7 days** | Unlimited reports + trend history; STOP anytime |

---

## Screens

<table>
  <tr>
    <td width="50%"><img src="docs/screens/01-landing.jpg" alt="Landing and mode picker" /><br /><sub><b>Landing</b> — mode picker, custom prompt, OTP binding</sub></td>
    <td width="50%"><img src="docs/screens/02-practice.jpg" alt="Live practice arena" /><br /><sub><b>Practice</b> — calibration, on-device vision, timer, recorder</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screens/03-report.jpg" alt="Report and replay" /><br /><sub><b>Report</b> — score, replay pins, rewrite, unlock</sub></td>
    <td width="50%"><img src="docs/screens/04-progress.jpg" alt="Progress dashboard" /><br /><sub><b>Progress</b> — trendline, countdown, mentor tips, pass</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screens/05-cohorts.jpg" alt="Cohorts and recruiter view" /><br /><sub><b>Cohorts</b> — challenge builder, consented invites, leaderboard</sub></td>
    <td width="50%"><img src="docs/screens/06-simulator.jpg" alt="Judge simulator and webhook inspector" /><br /><sub><b>Simulator</b> — virtual handset, webhook inspector</sub></td>
  </tr>
</table>

---

## Features

- **Six working screens** — no static mockups; React 19 SPA with client-side routing.
- **Real on-device analysis** — `getUserMedia` + MediaPipe HolisticLandmarker
  (478 face, 33 pose, 2×21 hand landmarks), 3-second calibration, gaze/posture/gesture
  events, WebAudio RMS for WPM and pause detection.
- **Local video** — MediaRecorder (MIME feature-detected) writes to IndexedDB; the report
  screen replays it with clickable timeline pins.
- **Server-side persistence** — SQLite stores users, sessions, reports, transactions,
  cohorts, consent, SMS and webhook logs.
- **Two-step CaaS** — debit inserts the ledger row before the call, returns `P1003` and a
  31-digit `requestCorrelator`; verification never restarts generation; settlement happens
  only on the charging notification, comparing `paidAmount` and `balanceDue`.
- **Weekly subscription** — disclosure recorded in `consent_log`, BDT 15 = 1500 poisha,
  one-step STOP, mirror updated from the subscriber notification.
- **All five webhooks** — acknowledge `200 S1000` first, verify `applicationId` where
  present, dedupe on the documented keys, normalise SMPP delivery statuses.
- **MO SMS commands** — `STOP` / `UNSUB` / `OFF` opt-out, `PM TIPS`, and
  `PM FEEDBACK <shareCode> <tip>` for mentor notes.
- **Background jobs** — 5-minute charge reconciliation (never re-debits), 1-hour pre-viva
  SMS reminder, subscription expiry, USSD TTL, dedupe cleanup.
- **Judge simulator** — sandbox charges settle in a separate ledger (`simulated = 1`) and
  never touch real money.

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
        HOOK[5 webhooks]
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
    APPLINK -->|charging + subscription + SMS + USSD| HOOK --> DB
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
| Server | Node 20+, Express 5.3, TypeScript 7, `tsx` |
| Database | SQLite via better-sqlite3 13 (WAL) |
| Validation | Zod 4 |
| Auth | jsonwebtoken 9 + httpOnly cookie |
| Jobs | setInterval workers (reconcile, reminders, expiry) |
| AI (optional) | `@google/genai` 3.6 — not wired yet; analysis runs locally/server-side |

---

## Quick start

### Prerequisites

- Node.js **20 or newer** (developed on 24)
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

1. **Bind a SIM** — enter any valid Banglalink-format number, e.g. `01988123456`. Click
   *Send OTP & start*. In mock mode the 6-digit code appears inside the modal. Verify.
2. **Practice** — pick a mode; allow camera + mic, or click *Run without camera*.
   After the 3-second calibration a 60-second (120 for IELTS) run starts. Speak; press
   *Stop & generate feedback*.
3. **Report** — the free preview shows the score and headline stats. Click *Unlock*,
   choose *Pay per mock*, and use the OTP shown by the sandbox. The charge settles through
   the charging-notification path and the full report unlocks.
4. **Progress** — start/stop the BDT 15 weekly pass, edit the target date, copy the share
   code, export a CSV.
5. **Cohorts** — create a challenge, confirm consent, dispatch invites, inspect the leaderboard.
6. **Simulator** — trigger OTP SMS, run a CaaS debit, open the USSD menu, watch the webhook
   inspector fill with contract-shaped payloads.

> Everything above works offline from the carrier. Real Applink traffic requires
> `APPLINK_MODE=live`, live credentials and a static egress IP.

---

## Configuration

All variables live in `server/.env`.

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
| `APPLINK_USSD_SEND_URL` | live only | `…/ussd/send` | |
| `APPLINK_SUBSCRIPTION_SEND_URL` | live only | `…/subscription/send` | |
| `APPLINK_SUBSCRIPTION_QUERY_BASE_URL` | optional | `…/subscription/query-base` | |
| `APPLINK_SUBSCRIPTION_CHARGING_INFO_URL` | optional | `…/subscription/getSubscriberChargingInfo` | Used by reconciliation only |
| `APPLINK_CAAS_DEBIT_URL` | live only | `…/caas/direct/debit` | Must be paired with verify |
| `APPLINK_CAAS_OTP_VERIFY_URL` | live only | `…/caas/otp/verify` | |
| `APPLINK_CAAS_BALANCE_URL` | optional | `…/caas/get/balance` | Confirm provisioning first |
| `SIMULATOR_ENABLED` | no | `true` | Enables judge simulator routes |
| `DB_PATH` | no | `data/pitchmirror.db` | SQLite file |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | no | — | Reserved; local analysis is used today |

Startup refuses to boot with missing credentials or with only one of the two CaaS URLs.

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
| `POST /api/applink/ussd/receive` | `requestId` |
| `POST /api/applink/subscription/notify` | `subscriberId` + `status` + `timeStamp` |
| `POST /api/applink/caas/charging-notification` | `externalTrxId` + `statusCode` |

All five return `200 {"statusCode":"S1000","statusDetail":"Success"}` even for malformed,
wrong-application or duplicate payloads. The subscriber notification carries the API
password; it is masked before it can reach a log.

---

## Project structure

```
pitchmirror-pro/
├── client/                       # React 19 + Vite SPA
│   ├── public/
│   │   ├── models/holistic_landmarker.task
│   │   └── wasm/                 # MediaPipe wasm runtime
│   └── src/
│       ├── components/           # AppShell, UI primitives
│       ├── lib/                  # api, store, vision, recorder, analysis, format, router
│       └── screens/              # Landing, Practice, Report, Progress, Cohorts, Simulator
├── server/                       # Express + TypeScript + SQLite
│   ├── .env.example
│   └── src/
│       ├── applink/client.ts     # single post() + contract guards
│       ├── db/index.ts           # schema, seeds, helpers
│       ├── routes/               # auth, sessions, billing, sms, cohorts, simulator
│       ├── webhooks/applink.ts   # five callbacks
│       ├── config.ts auth.ts analysis.ts charge.ts jobs.ts index.ts
│       └── data/pitchmirror.db
├── docs/
│   ├── screens/                  # screenshots used in this README
│   ├── diagrams/                 # architecture + CaaS flow
│   ├── pitchmirror-architecture-corrected.md
│   └── PitchMirror_Pro_Architecture_Corrected_v2.docx
├── BUILD_LOG.md                  # full build history, fixes, verification
├── AGENTS.md                     # Applink rules for coding agents
└── README.md
```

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

Verified behaviours: OTP bind → practice → persisted report → CaaS unlock; partial
payments never unlock; `PM TIPS`, `STOP`, and `PM FEEDBACK <shareCode>` over MO SMS;
subscription start/stop with consent evidence; cohort create/invite/leaderboard.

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
HTTPS with a complete certificate chain (never disable TLS verification), the five callback
URLs registered in the Applink portal, and the egress IP added to *Allowed Host Addresses*.

---

## Limitations & roadmap

- **Gemini is not wired.** The report engine runs locally (same rubric on client and server).
  Adding `@google/genai` with a pinned model is the next feature.
- **Live Applink mode is untested** because it needs real provisioning. The code paths exist
  and follow the published contract.
- **Video stays in the browser.** Server-fetched reports carry no video; replay works for
  runs recorded in the same browser profile.
- **Demo seed data** (3 reports, 1 cohort, 5 candidates) is included. Clear `localStorage`
  and `server/data/pitchmirror.db` for a pristine start.
- **No app test suite yet** — typecheck/build plus manual and scripted e2e only.

Roadmap: wire Gemini structured output · add Vitest/Supertest · Redis-backed USSD/queue
store · Caddy/VPS deployment script · real cohort leaderboard aggregation from reports.

---

## Credits

- Built for **AppQuest 2.0** (Theme 2, Category 05, UN SDG 4 & 8).
- Applink contract and tooling: **hSenid Mobile Solutions** —
  [Applink-as-a-Skill](https://github.com/hSenidMobileCPaaS/Applink-as-a-Skill).
- Carrier network: **Banglalink**, Bangladesh.
- UI direction derived from a Google Stitch design export, rebuilt as a working React app.
- Full engineering history: [BUILD_LOG.md](BUILD_LOG.md).
