# PitchMirror

**Practice interviews and IELTS speaking. Review clear, measurable feedback.**

A browser-based speaking coach built for **AppQuest 2.0** (Human Potential, Health & Society; UN SDGs 4 and 8). The project combines local camera analysis, browser speech recognition, rule-based scoring, optional free AI question generation, and a Banglalink AppLink integration prototype.

> **Project status:** Hackathon prototype. Local development defaults to mock billing. Live AppLink traffic has not been production-validated.

[![React](https://img.shields.io/badge/React-19.3-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![Banglalink AppLink](https://img.shields.io/badge/Banglalink-AppLink-F16724)](https://dev.applink.com.bd)

## Contents

- [Product overview](#product-overview)
- [Practice arenas](#practice-arenas)
- [User flow](#user-flow)
- [Architecture and data boundaries](#architecture-and-data-boundaries)
- [Privacy and data handling](#privacy-and-data-handling)
- [Technology stack](#technology-stack)
- [Quick start](#quick-start)
- [Optional AI question generation and STAR review](#optional-ai-question-generation-and-star-review)
- [AppLink integration](#applink-integration)
- [API routes](#api-routes)
- [Configuration](#configuration)
- [Development checks](#development-checks)
- [Limitations and production readiness](#limitations-and-production-readiness)
- [Repository layout](#repository-layout)

## Product overview

PitchMirror helps candidates practise spoken answers, review delivery, and prepare for real interviews or IELTS Speaking tests.

| Capability              | What it does                                                                                 |
| ----------------------- | -------------------------------------------------------------------------------------------- |
| Interview practice      | Three behavioural competencies with timed preparation and answers                            |
| IELTS Speaking practice | Part 1 questions, Part 2 cue card, and Part 3 discussion                                     |
| Delivery feedback       | Estimates pace, pauses, English and Banglish fillers, gaze, posture, and gestures           |
| Local replay            | Stores camera video in the current browser profile and links flagged moments to the timeline |
| AI question sets        | Optional OpenRouter free-model generation for Job Interview and IELTS only                   |
| AI STAR review          | Optional per-answer STAR scoring for the Job Interview arena; rule fallback stays available  |
| Carrier integration     | Prototype OTP, SMS, subscription, and two-step CaaS flows through the backend                 |

The Home page shows **Job and Behavioral Interview** and **IELTS Speaking**.

## Practice arenas

| Arena                        | Route              | Default practice shape                                                                                                 | AI-generated option                                                    |
| ---------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Job and Behavioral Interview | `/arena/interview` | Ownership, failure, and conflict; 15 seconds to prepare and 90 seconds to answer each                                  | Generates three behavioural questions from role or topic context       |
| IELTS Speaking               | `/arena/ielts`     | Part 1: four 25-second questions; Part 2: 60-second preparation and 120-second talk; Part 3: three 45-second questions | Generates the same three-part structure; choose target band 6, 7, or 8 |

Each arena has its own prompts, stages, timers, rubric, and report details. Base scores are produced by a deterministic rule engine. Job Interview answers are also sent for optional per-answer STAR evaluation when an evaluation key is configured. IELTS bands use deterministic validity checks plus optional AI relevance review; off-topic, repetitive or too-short answers are capped. IELTS band estimates are practice estimates, not official IELTS scores.

## User flow

```mermaid
flowchart TD
    HOME[Home] --> JOB[Job Interview]
    HOME --> IELTS[IELTS Speaking]

    JOB --> JCHOICE{Question source}
    IELTS --> ICHOICE{Question source}

    JCHOICE -->|Predefined| JFIXED[Fixed behavioural questions]
    JCHOICE -->|AI-generated| JAI[Role or topic context]
    JAI --> OR[OpenRouter free models]
    OR --> JPREVIEW[Review generated questions]

    ICHOICE -->|Predefined| IFIXED[Fixed IELTS test]
    ICHOICE -->|AI-generated| IAI[Topics and target band]
    IAI --> OR
    OR --> IPREVIEW[Review Part 1, cue card, Part 3]

    JFIXED --> BRIEF[Arena briefing]
    JPREVIEW --> BRIEF
    IFIXED --> BRIEF
    IPREVIEW --> BRIEF

    BRIEF --> RUN[Timed practice]
    RUN --> REPORT[Report detail]

    NAV[Report navigation] --> EMPTY[Report landing]
    EMPTY --> LIST[All reports]
    LIST --> REPORT
```

Finishing a practice run opens that run’s report directly. The **Report** navigation tab opens a separate landing screen, then the report list, so it never chooses a session automatically.

## Architecture and data boundaries

```mermaid
flowchart LR
    subgraph Browser["Browser: React + Vite"]
        UI[Practice UI]
        CAM[Camera frames]
        MIC[Microphone stream]
        MP[MediaPipe vision]
        WA[WebAudio metrics]
        WS[Web Speech transcript]
        IDB[(IndexedDB video)]
        RULES[Rule-based scoring and timeline pins]
    end

    subgraph API["Server: Express + TypeScript"]
        ROUTES[Auth, sessions, reports, billing, AI]
        DB[(SQLite)]
        JOBS[Scheduled workers]
        HOOKS[Five AppLink webhook routes]
        CLIENT[AppLink client]
    end

    OR[OpenRouter free models]
    APPLINK[Banglalink AppLink]

    CAM --> MP
    CAM --> IDB
    MIC --> WA
    MIC --> WS
    MP --> RULES
    WA --> RULES
    WS --> RULES
    RULES -->|Transcript, metrics, analysis, pins| ROUTES
    ROUTES <--> DB
    ROUTES -->|Typed question context only| OR
    OR -->|Validated question plan| ROUTES
    ROUTES --> CLIENT
    CLIENT -->|Live mode only| APPLINK
    APPLINK -->|SMS, subscription, charge callbacks| HOOKS
    HOOKS --> DB
    JOBS --> DB
    UI --> RULES
```

### AppLink charge flow

```mermaid
sequenceDiagram
    actor Candidate
    participant Browser
    participant API as PitchMirror API
    participant Carrier as Banglalink AppLink
    participant DB as SQLite

    Candidate->>Browser: Accept price and request report unlock
    Browser->>API: POST /api/billing/caas/initiate
    API->>DB: Persist externalTrxId before debit
    API->>Carrier: POST /caas/direct/debit
    Carrier-->>API: P1003 + requestCorrelator
    API-->>Browser: OTP sent; charge is still pending
    Candidate->>Browser: Enter OTP
    Browser->>API: POST /api/billing/caas/verify
    API->>Carrier: POST /caas/otp/verify using same correlator
    Carrier-->>API: Verification response
    Carrier->>API: Charging notification
    API->>DB: Settle only after notification confirms full payment
```

The diagrams describe intended data flow. The live payment and callback deployment still requires the production-readiness work listed below.

## Privacy and data handling

| Data                      | Current handling                                                                                                                                                            |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Camera video              | Recorded to IndexedDB when camera recording is enabled. The app does not upload the video; replay requires the same browser profile.                                        |
| Raw microphone audio      | Processed locally for volume and pause estimates. The app does not upload a separate raw audio file.                                                                        |
| Speech transcript         | Created with the browser Web Speech API. Included in the report request and stored in the server’s SQLite report record.                                                    |
| Delivery metrics and pins | Sent with the report and stored server-side.                                                                                                                                |
| AI question context       | Sent to the server, then to OpenRouter only when AI generation is used. The server applies basic phone/email pattern masking; do not submit sensitive personal information. |
| AI STAR evaluation        | Each interview answer transcript is sent to OpenRouter when that answer ends and AI review is enabled. Same masking applies. |
| AI chat history           | Not persisted as a conversation. The generated plan exists in the current browser session and report flow.                                                                  |

**Video privacy does not mean transcript privacy:** transcripts leave the browser to be stored by the app’s backend. Browser speech-recognition processing may also depend on browser-vendor behavior.

## Technology stack

| Area                   | Current implementation                                     |
| ---------------------- | ---------------------------------------------------------- |
| Client                 | React 19, Vite 8, TypeScript 7, Tailwind CSS 4             |
| State                  | Zustand with browser persistence                           |
| Vision                 | MediaPipe Tasks Vision, local WASM and model assets        |
| Speech                 | Browser Web Speech API; Chrome or Edge recommended         |
| Audio                  | WebAudio RMS measurements for live level, pace, and pauses |
| Video                  | MediaRecorder + IndexedDB                                  |
| Server                 | Node.js, Express 5, TypeScript, `tsx`                      |
| Database               | Node’s built-in `node:sqlite` API, WAL mode                |
| Validation             | Zod                                                        |
| Authentication         | JWT in an HTTP-only cookie                                 |
| AI question generation | OpenRouter; optional, free model IDs only                  |
| Carrier services       | Banglalink AppLink, called by the server only              |

Use Node.js 24 or newer. The server imports Node’s built-in `node:sqlite` module.

## Quick start

### Requirements

- Node.js 24+
- npm
- Chrome or Edge for browser speech recognition
- Camera and microphone for vision/video features; microphone-only practice is also supported

### 1. Clone and install

From PowerShell:

```powershell
git clone https://github.com/Prince02031/PitchMirror-by-App_ocalypse.git
cd PitchMirror-by-App_ocalypse\pitchmirror-pro\server
npm run dev

cd ..\client
npm run dev
```

From macOS or Linux:

```bash
git clone https://github.com/Prince02031/PitchMirror-by-App_ocalypse.git
cd pitchmirror-pro/server
npm ci

cd ../client
npm ci
```

### 2. Configure the server

Create the local environment file:

```powershell
cd ..\server
Copy-Item .env.example .env
```

On macOS or Linux, use `cp .env.example .env`.

The server requires `JWT_SECRET`, `APPLINK_APP_ID`, and `APPLINK_PASSWORD` even in mock mode. For a local demo, keep `APPLINK_MODE=mock` and use placeholder credentials from `.env.example`. Generate a local JWT secret with:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Put the output in `JWT_SECRET`. Never commit `server/.env`.

### 3. Start the API and client

Run each command in a separate terminal:

```bash
cd pitchmirror-pro/server
npm run dev
```

```bash
cd pitchmirror-pro/client
npm run dev
```

Open **http://localhost:5173**. Vite proxies `/api` and `/webhooks` to the API on port `4000`.

Check the API at **http://localhost:4000/api/health**.

### 4. Build

```bash
cd pitchmirror-pro/client
npm run build

cd ../server
npm run build
```

## Optional AI question generation and STAR review

AI question generation is available for Job Interview and IELTS. Per-answer STAR review is available for the Job Interview arena. A polished spoken rewrite is available for both arenas; the deterministic rule engine remains the fallback.

Use two keys so question generation and evaluation do not share one free-model quota:

```dotenv
OPENROUTER_API_KEY=sk-or-...        # question generation
OPENROUTER_EVAL_API_KEY=sk-or-...   # STAR evaluation + polished rewrite
```

1. Create an OpenRouter API key.
2. Add it to `pitchmirror-pro/server/.env`:

   ```dotenv
   OPENROUTER_API_KEY=sk-or-your-key
   ```

3. Restart the API.

`OPENROUTER_MODELS` can optionally override the configured free-model IDs. The server combines configured IDs with OpenRouter’s live free text-model catalogue, then caps the candidate list. Model availability, latency, and free-tier quota are controlled by OpenRouter; generation and scoring are best-effort, not guaranteed. The predefined question set and rule-based STAR scores remain available when AI fails.

Interview STAR review sends each answer transcript with its question when that answer ends, scores all four beats independently, and returns missing beats plus a short rewrite. IELTS and any interview answer without a per-answer rewrite use `POST /api/ai/polish` to produce one full polished answer. It never merges answers before scoring.

The API key must stay server-side. Never use a `VITE_`-prefixed variable for it.

## AppLink integration

`APPLINK_MODE=mock` is the default and does not call Banglalink. Use it for local development. The app also has a judge simulator with a separate simulated transaction ledger. The simulator is hidden when `APPLINK_MODE=live`; set `SIMULATOR_ENABLED=false` to hide it in every mode.

In live mode, the server calls only services configured through individual `APPLINK_*_URL` variables. Do not add a shared base URL or configure services that were not provisioned for your application.

| Flow                   | Server behavior                                                                                                                              |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| SIM binding            | `/otp/request` then `/otp/verify`; creates the app’s own JWT session                                                                         |
| One-time report charge | `/caas/direct/debit` returns `P1003`; `/caas/otp/verify` verifies the same `requestCorrelator`; the charging notification settles the ledger |
| Weekly pass            | Subscription register/unregister, with amount and frequency disclosure                                                                       |
| SMS                    | `/sms/send`, including report cheat-sheets and scheduled reminders                                                                           |

Inbound SMS also supports `STOP`, `UNSUB`, and `OFF` opt-out commands, plus `PM TIPS` and `PM FEEDBACK <shareCode> <tip>`.

The four callback routes are:

| Callback                  | Route                                          |
| ------------------------- | ---------------------------------------------- |
| SMS received (MO)         | `POST /api/applink/sms/receive`                |
| SMS delivery report       | `POST /api/applink/sms/report`                 |
| Subscription notification | `POST /api/applink/subscription/notify`        |
| Charging notification     | `POST /api/applink/caas/charging-notification` |

AppLink returns the result in `statusCode`, not the HTTP status. `P1003` means the OTP was sent; it does **not** mean money was charged. The charging notification is authoritative.

## API routes

| Area                    | Routes                                                                                                                                               |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Health                  | `GET /api/health`                                                                                                                                    |
| Authentication          | `POST /api/auth/otp/request`, `/api/auth/otp/verify`, `/api/auth/logout`                                                                             |
| Reports                 | `POST /api/sessions/analyze`; `GET /api/reports`, `/api/reports/:id`; `DELETE /api/reports/:id`                                                      |
| Scheduling and feedback | `POST /api/sessions/:id/schedule`; `GET /api/mentor-feedback`                                                                                        |
| Billing                 | `POST /api/billing/caas/initiate`, `/api/billing/caas/verify`; `GET /api/billing/sub/status`; `POST /api/billing/sub/start`, `/api/billing/sub/stop` |
| SMS                     | `POST /api/sms/send`, `/api/sms/cheat-sheet`; `GET /api/sms/logs`                                                                                    |
| AI questions            | `GET /api/ai/status`; `POST /api/ai/interview/plan`, `/api/ai/ielts/plan`                                                                            |
| AI STAR evaluation      | `POST /api/ai/interview/evaluate`                                                                                                                     |
| AI polished rewrite     | `POST /api/ai/polish`                                                                                                                                |
| Cohorts                 | `GET /api/cohorts`; `POST /api/cohorts`, `/api/cohorts/:id/invite`; `GET /api/cohorts/:id/leaderboard`                                               |
| Simulator               | `POST /api/simulator/charge`                                                                                                                         |
| Webhook logs            | `GET /api/webhooks/logs`                                                                                                                             |

## Configuration

All secrets and endpoints belong in `pitchmirror-pro/server/.env`.

| Variable                                                | Purpose                                                                                         |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `PORT`                                                  | API port; defaults to `4000`                                                                    |
| `NODE_ENV`                                              | Set to `production` to mark the JWT cookie `Secure`                                             |
| `JWT_SECRET`                                            | Required cookie-signing secret                                                                  |
| `APPLINK_APP_ID`, `APPLINK_PASSWORD`                    | Required AppLink credentials; use placeholders in mock mode                                     |
| `APPLINK_MODE`                                          | `mock` by default; `live` enables configured carrier calls                                      |
| `APPLINK_OTP_REQUEST_URL`, `APPLINK_OTP_VERIFY_URL`     | SIM-binding OTP endpoints                                                                       |
| `APPLINK_SMS_SEND_URL`                                  | SMS send endpoint                                                                               |
| `APPLINK_SUBSCRIPTION_SEND_URL`                         | Subscription register/unregister endpoint                                                       |
| `APPLINK_SUBSCRIPTION_QUERY_BASE_URL`                   | Optional base-size endpoint                                                                     |
| `APPLINK_SUBSCRIPTION_CHARGING_INFO_URL`                | Optional subscription charging-info endpoint                                                    |
| `APPLINK_CAAS_DEBIT_URL`, `APPLINK_CAAS_OTP_VERIFY_URL` | CaaS endpoints; configure both or neither                                                       |
| `APPLINK_CAAS_BALANCE_URL`                              | Optional balance endpoint; confirm provisioning first                                           |
| `SIMULATOR_ENABLED`                                     | Defaults to `true`; set `false` to hide the simulator in every mode                              |
| `DB_PATH`                                               | Optional SQLite database path; defaults to `server/data/pitchmirror.db` when run from `server/` |
| `OPENROUTER_API_KEY`                                    | Optional key for AI question generation                                                        |
| `OPENROUTER_EVAL_API_KEY`                               | Separate free key for per-answer STAR evaluation and polished rewrites                          |
| `OPENROUTER_MODELS`                                     | Optional comma-separated model IDs; otherwise the server’s configured defaults are used         |
| `OPENROUTER_BASE_URL`                                   | Optional OpenRouter API base URL                                                                |
| `OPENROUTER_SITE_URL`, `OPENROUTER_APP_NAME`            | Optional OpenRouter attribution headers                                                         |

`GEMINI_API_KEY` and `GEMINI_MODEL` remain in configuration but are not used by the current scoring or question-generation flow.

## Development checks

Run checks from each package directory:

```bash
# Client
cd pitchmirror-pro/client
npm run typecheck
npm run build

# Server
cd ../server
npm run typecheck
npm run build
```

There is no dedicated automated unit or end-to-end test suite for the application yet. Use mock mode for manual flow testing; live carrier behavior requires an AppLink-provisioned environment.

## Deployment notes

No production deployment configuration is included. A live deployment needs:

- A stable HTTPS origin for the client, API, and all four callback routes.
- A static server egress IP registered with AppLink.
- Public callback URLs registered in the AppLink portal and restricted to approved AppLink source IPs at the network edge.
- Persistent storage for `DB_PATH` and an always-running API process for scheduled jobs.
- Production secrets supplied by the host’s secret manager, not committed files.
- A security and payment-flow review before enabling live charges.

## Limitations and production readiness

- IELTS bands and all readiness/rubric scores are practice estimates, not official or externally validated scores. Off-topic, repetitive, or too-short IELTS answers are capped.
- Web Speech API support varies by browser. Chrome or Edge is recommended; unsupported browsers still allow timed practice but have no transcript-based scoring.
- Gaze and posture estimates require camera permission. Microphone-only mode cannot provide those measurements or a local video replay.
- AI generation depends on free OpenRouter model availability and quota. The fallback chain cannot guarantee a response.
- Cohort invitations and candidate data are demo/prototype behavior; they are not a complete production recruitment pipeline.
- AppLink live mode has not been validated with provisioned production credentials. A production deployment needs a static egress IP, public HTTPS callback URLs registered with AppLink, IP restrictions at the network edge, and end-to-end tests with whitelisted numbers.
- **Do not use live mode with real subscribers until billing unlock fallbacks, callback processing, subscription state, and consent handling have had a dedicated production review.** The current project is a prototype, not a certified payment service.

## Repository layout

```text
.
├── README.md
├── docs/
│   ├── pitchmirror-architecture-corrected.md
│   └── PitchMirror_Pro_Architecture_Corrected_v2.docx
└── pitchmirror-pro/
    ├── client/
    │   ├── public/models/              # Local MediaPipe model
    │   ├── public/wasm/                # MediaPipe runtime
    │   └── src/
    │       ├── components/
    │       ├── lib/                    # API, rules, arenas, speech, vision, pins, storage
    │       └── screens/                # Home, arenas, reports, progress, simulator
    ├── server/
    │   ├── .env.example
    │   └── src/
    │       ├── ai/                     # OpenRouter fallback + arena question schemas
    │       ├── applink/                # Server-only carrier client
    │       ├── db/                     # SQLite schema and helpers
    │       ├── routes/
    │       └── webhooks/
    ├── docs/diagrams/                  # Original design diagrams
    ├── BUILD_LOG.md
```

## License

No project license is currently included. Contact the repository owner before reusing or redistributing this code.
