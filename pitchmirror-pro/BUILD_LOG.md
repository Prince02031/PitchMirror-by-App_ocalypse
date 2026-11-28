# PitchMirror — Build Log & Project Status

> **Scope note:** Thesis Viva was removed from the product. Current arenas are Job Interview and IELTS Speaking only. References to Thesis Viva below describe earlier builds and are kept as history.
>
> **Scope note:** USSD was removed because this Applink account has no USSD provisioning. Opt-out runs through SMS `STOP` and the dashboard stop button. USSD references below describe earlier builds and are kept as history.

Last updated: 2026-11-27
Workspace: `C:\applink\pitchmirror-pro`

This file records what was built, what was corrected, how it was verified, and what
remains. It is the single source of truth for the current state of the project.

---

## 1. What this project is

PitchMirror is an AI interview / thesis-viva / IELTS speaking coach for Bangladesh,
built for AppQuest 2.0 (Theme 2: Human Potential, Health & Society; UN SDG 4 & 8).
Webcam video stays local in the browser (IndexedDB); a compact audio clip and vision
telemetry drive analysis. Monetisation uses Banglalink AppLink: BDT 5 per report (CaaS
two-step OTP charge) or BDT 15/week (subscription).

Two deliverables exist:

- `docs/` — corrected architecture (Word + Markdown), rendered from the original PDF.
- `client/` + `server/` — the working application.

---

## 2. Work completed in this session

### 2.1 Applink skill review

- Read all 105 files under `C:\applink\.agents\skills\applink\` (only binary assets skipped).
- Ran the skill's own suite: `npm run check` → **112/112 tests pass**.
- Extracted the contract facts used throughout: 11 endpoints, 5 callbacks, 30 status
  codes, 6 handling classes, CaaS two-step flow, `P1003` semantics, dedupe keys,
  env-var conventions.

### 2.2 PitchMirror design document

- Extracted the original 12-page PDF to text and audited it against the Applink contract.
- Found 15 issues (wrong service id, port 7000 vs 8089, E1313/E1303 conflation, incorrect
  env names, login-path Applink calls, no reconciliation, simulator touching live ledger).
- Produced a corrected architecture:
  - `C:\applink\docs\PitchMirror_Pro_Architecture_Corrected_v2.docx`
  - `C:\applink\docs\pitchmirror-architecture-corrected.md`
  - Generator script: `C:\applink\docs\build_corrected_docx.py`

### 2.3 Frontend — real React app (not mockups)

The six Stitch mockups under `frontend/stitch_pitchmirror_pro_ui_design_system\` were
ported into `client/` as working React screens. The `frontend/` folder was only read;
nothing in it was modified.

Design system (from the Stitch export):

| Token | Value |
|---|---|
| Fonts | Newsreader (display), Plus Jakarta Sans (body), JetBrains Mono (metrics) |
| Primary | `#a33900` / `#cc4900` |
| Accent | `#006948`, soft `#85f8c4` |
| Surface | `#faf9f7`, containers `#f4f3f1 → #e9e8e6` |
| Radius | 4 / 8 / 12 / pill |
| Style | warm terracotta + emerald, glassmorphism, ambient glows, bento grids |

Screens and real behaviour:

| Screen | Route | Behaviour |
|---|---|---|
| Landing | `/` | Mode picker, custom prompt, MSISDN normalisation, server OTP modal (5-min, 5 attempts), JWT binding |
| Practice | `/practice` | getUserMedia, MediaPipe HolisticLandmarker (~8 FPS, face/pose/hands), 3 s calibration, 60/120 s timer, WebAudio RMS → WPM + pauses, MediaRecorder → IndexedDB, on-device report build |
| Report | `/report/:id` | IndexedDB video replay, clickable timeline pins, ±5 s, speed, loop pin, score dial, IELTS bars, before/after rewrite, Pocket SMS, server-backed two-step CaaS unlock, weekly pass with disclosure |
| Progress | `/progress` | Chart.js trend + cutoff line, velocity/filler metrics, countdown, target editor, reminder toggle, share code (server `shareCode`), mentor tips, subscription start/STOP, CSV export |
| Cohorts | `/cohorts` | Server-created cohorts, consent-gated invites, searchable/sortable leaderboard, scorecard modal, CSV export, batch sponsor |
| Simulator | `/simulator` | Virtual handset, SMS thread, CaaS consent sheet, interactive USSD (`mt-cont`/`mt-fin`), webhook inspector with contract-shaped payloads, copy cJSON/cURL, replay, clear |

Packages installed (exact): React 19.3.1, Vite 8.4.0, TypeScript 7.0.2, Tailwind 4.3.5,
Lucide 1.81.0, Chart.js 4.6.2 + react-chartjs-2 5.3.1, Zustand 5.1.0,
`@mediapipe/tasks-vision` 1.2.3, `idb` 8.0.4.

MediaPipe assets: wasm copied to `client/public/wasm/`; model at
`client/public/models/holistic_landmarker.task` (13.6 MB).

Corrected vs the mockups:

- Removed the fake HMAC-SHA256 webhook signature claim (Applink signs nothing).
- Charging payloads now use real fields (`externalTrxId`, `paidAmount`, `balanceDue`,
  `TotalAmount`, `internalTrxId`, `referenceId`).
- DLR, subscription and MO payloads corrected to the published contract.
- OTP is 5 minutes; SIM-binding OTP and CaaS OTP are separate flows.
- No "auto-charge" or "refund on early exit" promises.
- Share codes are server-generated and unguessable.
- No Applink call on login/page-load; entitlement comes from the local mirror.

### 2.4 Backend — fully implemented

`server/` is a real Express + TypeScript + SQLite service, not stubs.

- `src/config.ts` — the only environment reader; fail-loud startup; one URL per service;
  charging pair check; redacted config dump.
- `src/db/index.ts` — SQLite (WAL) with 13 tables: `users`, `otps`, `sessions`,
  `reports`, `transactions`, `cohorts`, `candidates`, `mentor_feedback`,
  `webhook_logs`, `consent_log`, `sms_log`, `ussd_sessions`, `webhook_dedupe`.
- `src/auth.ts` — JWT (7 d) in an httpOnly cookie; demo-user fallback before binding.
- `src/applink/client.ts` — single `post()` (credentials injected, 15 s timeout,
  `statusCode` branching); status classification; `toTelAddress`; `maskAddress`;
  `formatAmount`; `hasSubscriptionStatus`; guarded `broadcastSms`; 10-address cap;
  wrappers for OTP, SMS, subscription, charging info, CaaS debit/verify, USSD, balance.
- `src/charge.ts` — notification-only settlement; `S1000` required; partial payments
  never unlock.
- `src/analysis.ts` — server-side report computation (same rubric as the client).
- `src/jobs.ts` — 5 min charge reconciliation (never re-debits), 1 min pre-viva SMS
  worker, subscription expiry, USSD TTL, dedupe cleanup.
- Routers: auth, sessions/reports, billing, sms, cohorts, simulator, webhooks.

API surface:

```
POST /api/auth/otp/request          POST /api/auth/otp/verify        POST /api/auth/logout
POST /api/sessions/analyze          GET  /api/reports                GET  /api/reports/:id
POST /api/sessions/:id/schedule     GET  /api/mentor-feedback        GET  /api/webhooks/logs
GET  /api/sms/logs
POST /api/billing/caas/initiate     POST /api/billing/caas/verify
GET  /api/billing/sub/status        POST /api/billing/sub/start      POST /api/billing/sub/stop
POST /api/sms/send                  POST /api/sms/cheat-sheet
GET  /api/cohorts                   POST /api/cohorts
POST /api/cohorts/:id/invite        GET  /api/cohorts/:id/leaderboard
POST /api/simulator/charge
POST /api/applink/sms/receive       POST /api/applink/sms/report
POST /api/applink/ussd/receive      POST /api/applink/subscription/notify
POST /api/applink/caas/charging-notification
GET  /api/health
```

Packages installed (exact): Express 5.3.0, Zod 4.6.7, Multer 2.5.0, `@google/genai`
3.6.1, better-sqlite3 13.2.0, jsonwebtoken 9.0.3, cookie-parser 1.4.7, node-cron 4.6.0,
tsx 4.23.15, TypeScript 7.0.2.

### 2.5 Frontend ↔ backend connection

- OTP: server generates/validates the code, sets the JWT; demo code returned only in
  mock mode.
- Practice: `POST /api/sessions/analyze` persists the session and report; the returned
  server id is used in the URL.
- Report: server unlock state fetched; CaaS initiate/verify use the real endpoints;
  cheat-sheet calls the server.
- Progress: subscription start/STOP recorded server-side with consent evidence.
- Cohorts: create/invite/leaderboard server-backed.
- Simulator: charges settle a sandbox transaction in the server ledger.

### 2.6 Audit fixes (13)

1. Malformed JSON on `/api/applink/*` now returns 200 + `S1000` (was 400).
2. Webhook dedupe added for all five callbacks (`webhook_dedupe` table).
3. Webhooks acknowledge before any DB work (`queueMicrotask`).
4. `applicationId` verified where the payload carries it.
5. MO SMS handles `STOP`/`UNSUB`/`OFF` and `PM TIPS`, plus `PM FEEDBACK`.
6. DLR normalises SMPP spellings (`DELIVRD` → `DELIVERED`, etc.).
7. Settlement requires `statusCode === "S1000"`; partials never unlock.
8. AppLink client gained the seven contract helpers/guards (normaliser, masker,
   amount formatter, status prefix, broadcast guard, 10-address cap, base-size int).
9. Live subscription start checks `subscriptionStatus` prefix (`REGISTERED`/`TRIAL`).
10. Server returns `shareCode`; Progress displays the real code, so `PM FEEDBACK` works.
11. Added `GET /api/webhooks/logs` and `GET /api/sms/logs`.
12. USSD sessions evict after 2 minutes; dedupe rows after 6 hours.
13. `server/data/` gitignored; stray extracted-text file removed from the workspace root.

### 2.7 Distinct arenas (free AI)

The single shared Practice screen was replaced by three mode-specific arenas:

| Arena | Route | Structure | Scoring |
|---|---|---|---|
| Thesis Viva | `/arena/thesis` | 5 committee questions: contribution, method, evidence, limitations, hostile probe | Argument 30, method 30, evidence 20, critical 20 |
| Behavioural Interview | `/arena/interview` | 3 competencies × (15 s think + 90 s answer) | STAR 30, ownership 20, impact 25, delivery 25 |
| IELTS Speaking | `/arena/ielts` | Part 1 (4 questions) → Part 2 (60 s prep + 120 s talk) → Part 3 (3 questions) | Official four criteria, 25 each |

Free AI stack:

- **Transcript** — browser Web Speech API (`lib/speech.ts`), Chrome/Edge, no key.
- **Scoring** — deterministic rule engine (`lib/rules.ts`): filler lexicon including Banglish,
  STAR detection, thesis claim/method/evidence markers, IELTS fluency/lexis proxies.
- **Delivery** — MediaPipe gaze/posture plus WebAudio pauses/WPM.
- **Reports** — rubric breakdown, per-question scores, transcript source, confidence label;
  IELTS adds estimated bands with an explicit “not official” caveat.

Content and stage definitions live in `client/src/lib/arenas.ts`.
Reports persist `arena`, `rubricScores`, `stageResults`, `transcriptSource` and `confidence`
inside `report_json`; `POST /api/sessions/analyze` accepts the client-side analysis.

### 2.8 Verification (arenas)

- Thesis: brief → 5 stages → report `r-e2c9…` with rubric + per-question scores.
- Interview: STAR chips, 3 competencies → report with STAR breakdown.
- IELTS: Part 1 → cue card prep with notes → 120 s talk (notes read-only) → Part 3 → report
  with band block; auto-advance verified on the 25 s Part 1 timer.
- Landing cards route to the correct arena; nav “Arena” opens the last used arena.
- Custom abstract overrides the first thesis question.
- Zero console errors; client and server typecheck/build pass.

---

## 3. Verification evidence

| Check | Result |
|---|---|
| Applink skill suite (`npm run check`) | 112/112 pass |
| Callback torture suite (`scripts/test-callbacks.sh http://localhost:4000`) | 16/16 pass |
| Partial payment (`paidAmount 3.00`, `balanceDue 2.00`, `P1003`) | report stays locked |
| `PM TIPS` | top fixes SMS logged |
| `STOP PM` | user unregistered immediately |
| `PM FEEDBACK <shareCode> …` | row inserted, visible via `/api/mentor-feedback` |
| CaaS e2e via curl | `P1003` → OTP → `S1000` → tx `SETTLED` → report unlocked |
| Webhook replay | 200 `S1000`, single settlement |
| Subscription e2e | `REGISTERED` → consent 1500 poisha → `UNREGISTERED` |
| Cohort e2e | create → invite 10 → leaderboard 5 candidates |
| Browser e2e | OTP bind → practice → server report → unlock, 0 console errors |
| Typecheck | client + server pass |
| Production build | client + server pass |
| Secret scan | 0 hits |

Runtime at time of writing: API `http://localhost:4000` (detached process), client
`http://localhost:5173`.

---

## 4. How to run

```powershell
# API (needs server\.env, already created with demo values)
cd C:\applink\pitchmirror-pro\server
npm run dev

# Client
cd C:\applink\pitchmirror-pro\client
npm run dev
```

`server\.env` keys: `PORT`, `NODE_ENV`, `JWT_SECRET`, `GEMINI_API_KEY`,
`GEMINI_MODEL`, `APPLINK_MODE` (`live | mock | simulator`), `APPLINK_APP_ID`,
`APPLINK_PASSWORD`, one `APPLINK_*_URL` per provisioned service,
`SIMULATOR_ENABLED`, optional `DB_PATH`.

Test credentials in `.env` are placeholders (`APP_000001` / `demo-only`), not real
Applink values.

---

## 5. Known limitations / next steps

1. **Gemini not wired.** Analysis runs locally (client) and is recomputed on the server.
   Wire `@google/genai` with `GEMINI_API_KEY` and a pinned model.
2. **Live AppLink mode untested.** Needs real credentials, provisioning for all five
   APIs, and a static egress IP (`E1303` otherwise). Set `APPLINK_MODE=live` and
   populate the URL variables.
3. **No automated test suite for the app.** The Applink skill has tests; the app has
   typecheck/build and manual e2e only.
4. **Video is client-only by design.** Reports fetched from the server carry no video;
   replay works for locally recorded runs in the same browser profile.
5. **Demo seed data** (3 local reports, 1 cohort, 5 candidates) ships in the client
   store and SQLite. Clear `localStorage` and `server/data/pitchmirror.db` for a
   pristine first run.
6. **Static topology** documented but not provisioned: single VPS + Caddy for
   same-origin cookies, fixed egress IP, persistent SQLite, always-on cron.

---

## 6. Key files

```
C:\applink\
├── docs\
│   ├── PitchMirror_Pro_Architecture_Corrected_v2.docx
│   ├── pitchmirror-architecture-corrected.md
│   └── build_corrected_docx.py
├── pitchmirror-pro\
│   ├── BUILD_LOG.md                     ← this file
│   ├── AGENTS.md
│   ├── client\
│   │   ├── src\{screens,components,lib}\
│   │   └── public\{wasm,models}\
│   └── server\
│       ├── .env.example / .env
│       ├── src\{config,auth,analysis,charge,jobs,index}.ts
│       ├── src\applink\client.ts
│       ├── src\db\index.ts
│       ├── src\routes\*
│       ├── src\webhooks\applink.ts
│       └── data\pitchmirror.db
└── .agents\skills\applink\              ← external skill package (112 tests)
```
