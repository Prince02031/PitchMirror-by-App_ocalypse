# PitchMirror Pro — Corrected Architecture & Implementation Spec (v2)

Supersedes the errors and gaps in `PitchMirror_Pro_Complete_Design_Workflow_and_Architecture.pdf`.
Source of truth for the Applink contract: `.agents/skills/applink/` (catalog, curl reference, status codes).
Everything below is build-level: DDL, env names, state machines, jobs, middleware values.

---

## 1. Corrections to the v1 document

| # | v1 says | Correct | Impact if left |
|---|---|---|---|
| 1 | `validate caas-debit` | `validate caas-otp-generation` (and `caas-otp-verify`) | CLI exits 1: unknown service |
| 2 | `E1313` = bad credentials **or unprovisioned IP** | `E1313` = auth only; unprovisioned IP = **`E1303`** | Wrong debugging path on the most common deployment failure |
| 3 | Mock at `http://127.0.0.1:7000` | `http://127.0.0.1:8089` | Nothing listens on 7000 |
| 4 | `APPLINK_CAAS_VERIFY_URL`, `APPLINK_SUB_STATUS_URL`, `APPLINK_SUB_SEND_URL` | `APPLINK_CAAS_OTP_VERIFY_URL`, `APPLINK_SUBSCRIPTION_CHARGING_INFO_URL`, `APPLINK_SUBSCRIPTION_SEND_URL` | Skill scripts, smoke tests and mock config drift from the client |
| 5 | One `APPLINK_BASE_URL`, paths constructed | One variable per provisioned service; unset = refuse locally | Can't tell "not provisioned" from "network down"; E1309 at runtime instead of boot error |
| 6 | Returning users verified via `getSubscriberChargingInfo` | JWT + local `users.sub_status` mirror; charging-info is a reconciliation tool only (≤10 per call), never on the request path | Every login becomes a paid-capable call; violates the contract's identity rule |
| 7 | Telemetry calls "`getSubscriberChargingInfo`" freely | ≤10 `subscriberIds` per request; batch nightly | `E1312` on any batch > 10 |
| 8 | "Flips `unlocked=1`" on charging notification | Compare `paidAmount` == `amount_bdt` and `balanceDue == 0` first; non-zero balance = PARTIAL, no unlock | Partial payments unlock full reports; revenue leak |
| 9 | No charge reconciliation | Scheduled sweep of `PENDING`/`UNKNOWN` rows; never re-debit | Stuck rows, paid users with locked reports |
| 10 | Simulator writes the same ledger | Sandbox ledger via `transactions.simulated = 1` | Anyone can settle a fake charge on live data |
| 11 | `APPLINK_BASE_URL` switch live/mock | Keep standard per-service vars + `APPLINK_MODE`; mock URLs assigned explicitly | Skill tooling can't drive the mock |
| 12 | Gemini/MediaPipe versions unverified (`gemini-3.8-flash`, `@google/genai 3.6.1`, `tasks-vision 1.2.3`) | Pin versions only after `npm view <pkg> versions` confirms they exist; keep one budget fallback model | Day 2 build blocked on a nonexistent version |
| 13 | iPhone treated as "mobile browser" | Safari records `audio/mp4` (AAC), not `audio/webm;codecs=opus`; MediaRecorder MIME must be feature-detected | Recording fails on iPhone judges |
| 14 | `node-cron` on Render free web service | Free instances sleep; 1h reminder never fires | Demo miss on the retention feature |
| 15 | Cookie plan omitted | UI and API must be same-origin, or `SameSite=None; Secure` (blocked by Safari/Chrome third-party cookie policy) | Login works on dev machine, fails on judge devices |

---

## 2. Environment — corrected `server/.env.example`

Standard variable names, identical to every Applink template. No URL is constructed in code.

```bash
PORT=4000
NODE_ENV=production
JWT_SECRET=replace_with_64_char_random_secret
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite          # pin after verifying availability

# live | mock | simulator — selects which URL set is used; never a base URL
APPLINK_MODE=live
APPLINK_APP_ID=APP_XXXXXX
APPLINK_PASSWORD=replace-me

# Live endpoints (comment out anything not provisioned on your application)
APPLINK_OTP_REQUEST_URL=https://api.applink.com.bd/otp/request
APPLINK_OTP_VERIFY_URL=https://api.applink.com.bd/otp/verify
APPLINK_SMS_SEND_URL=https://api.applink.com.bd/sms/send
APPLINK_SUBSCRIPTION_SEND_URL=https://api.applink.com.bd/subscription/send
APPLINK_SUBSCRIPTION_QUERY_BASE_URL=https://api.applink.com.bd/subscription/query-base
APPLINK_SUBSCRIPTION_CHARGING_INFO_URL=https://api.applink.com.bd/subscription/getSubscriberChargingInfo
APPLINK_CAAS_DEBIT_URL=https://api.applink.com.bd/caas/direct/debit
APPLINK_CAAS_OTP_VERIFY_URL=https://api.applink.com.bd/caas/otp/verify
APPLINK_USSD_SEND_URL=https://api.applink.com.bd/ussd/send
# APPLINK_CAAS_BALANCE_URL=https://api.applink.com.bd/caas/get/balance   # confirm with support first

# Local development overrides (APPLINK_MODE=mock)
# APPLINK_OTP_REQUEST_URL=http://127.0.0.1:8089/otp/request
# ...one line per service; port 8089 is the mock default

# Judge simulator (APPLINK_MODE=simulator)
SIMULATOR_ENABLED=true
```

Startup rules (enforced in `server/src/config.ts`):

1. `APPLINK_APP_ID` and `APPLINK_PASSWORD` missing → process refuses to start, names the variable.
2. `APPLINK_MODE=mock` but any `APPLINK_*_URL` still points at `api.applink.com.bd` → warn loudly.
3. Exactly one of `APPLINK_CAAS_DEBIT_URL` / `APPLINK_CAAS_OTP_VERIFY_URL` set → refuse to start.
4. Any wrapper whose URL is unset throws `EndpointNotConfigured(service)` before any network call.
5. `describeConfig()` logs `applicationId` and `**redacted**` password, never the real value.

---

## 3. Deployment topology — fix P0s in one move

Recommended for the 4-day build: **one small VPS** (Hetzner/Contabo/DigitalOcean, ~USD 5) running Caddy + Node + SQLite + cron. It solves four blockers at once:

| Blocker | Solved by |
|---|---|
| Static egress IP (E1303) | The VPS public IP **is** the egress IP. Run `curl -4 https://api.ipify.org` on it, add to *Allowed Host Addresses* in the Applink portal |
| Third-party cookie blocking | Caddy serves UI and API on one origin: `/` → static build, `/api/*` and `/webhooks/*` → Node :4000 |
| SQLite wiped on redeploy | SQLite file lives on the VPS disk (`/var/lib/pitchmirror/pitchmirror.db`), backed up nightly |
| Sleeping cron | systemd timer / node-cron on an always-on host |

Caddyfile:

```
pitchmirror.example.com {
    handle /api/* { reverse_proxy 127.0.0.1:4000 }
    handle /webhooks/* { reverse_proxy 127.0.0.1:4000 }
    handle { root * /srv/pitchmirror/client/dist; try_files {path} /index.html; file_server }
}
```

If Vercel + Render must stay: Vercel `vercel.json` rewrite `/api/*` → Render URL (first-party cookie), Render paid instance with persistent disk, and a static-egress solution. This is more moving parts for the same result; the VPS is less demo risk.

Cookie: `httpOnly`, `Secure`, `SameSite=Lax` — valid because same-origin. Never `None` unless truly cross-site (and then Safari judges fail).

---

## 4. Database — corrected DDL (`better-sqlite3`)

Money stored as **integer poisha** (`amount_bdt` column holds poisha × 100; 500 = BDT 5.00) or `TEXT "5.00"`. Never REAL. Use `PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;`

```sql
CREATE TABLE users (
  id                INTEGER PRIMARY KEY,
  msisdn            TEXT NOT NULL UNIQUE,          -- tel:88019..., opaque, never parsed
  otp_verified      INTEGER NOT NULL DEFAULT 0,
  sub_status        TEXT NOT NULL DEFAULT 'UNREGISTERED',  -- mirror only
  sub_expires_at    TEXT,
  sub_confirmed_at  TEXT,                          -- when mirror last confirmed
  created_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE sessions (
  id                     INTEGER PRIMARY KEY,
  user_id                INTEGER NOT NULL REFERENCES users(id),
  mode                   TEXT NOT NULL,            -- VIVA | JOB | IELTS | PITCH | CUSTOM
  prompt_text            TEXT NOT NULL,
  duration_sec           INTEGER NOT NULL,
  vision_summary_json    TEXT,
  scheduled_interview_at TEXT,
  sms_reminder_sent      INTEGER NOT NULL DEFAULT 0,
  created_at             TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE reports (
  id              INTEGER PRIMARY KEY,
  session_id      INTEGER NOT NULL REFERENCES sessions(id),
  unlocked        INTEGER NOT NULL DEFAULT 0,
  readiness_score INTEGER,
  ielts_band_json TEXT,
  report_json     TEXT NOT NULL,
  share_code      TEXT NOT NULL UNIQUE,            -- nanoid(12), unguessable
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE transactions (
  external_trx_id TEXT PRIMARY KEY,                -- generated server-side, written BEFORE debit
  user_id         INTEGER NOT NULL REFERENCES users(id),
  report_id       INTEGER NOT NULL REFERENCES reports(id),
  amount_bdt      INTEGER NOT NULL,                -- poisha: 500 = BDT 5.00
  correlator      TEXT,                            -- requestCorrelator from debit
  internal_trx_id TEXT,
  status          TEXT NOT NULL DEFAULT 'PENDING'
                  CHECK (status IN ('PENDING','OTP_SENT','VERIFIED','SETTLED','PARTIAL','FAILED','UNKNOWN')),
  simulated       INTEGER NOT NULL DEFAULT 0,
  paid_amount     INTEGER,
  balance_due     INTEGER,
  last_notification_at TEXT,
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_tx_status ON transactions(status, updated_at);

CREATE TABLE cohorts (
  id           INTEGER PRIMARY KEY,
  creator_name TEXT NOT NULL,
  org_name     TEXT NOT NULL,
  question_text TEXT NOT NULL,
  invite_code  TEXT NOT NULL UNIQUE,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE mentor_feedback (
  id             INTEGER PRIMARY KEY,
  report_id      INTEGER NOT NULL REFERENCES reports(id),
  sender_msisdn  TEXT NOT NULL,
  tip_text       TEXT NOT NULL,
  received_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE webhook_logs (
  id                 INTEGER PRIMARY KEY,
  channel            TEXT NOT NULL,
  direction          TEXT NOT NULL,                -- in | out
  masked_payload_json TEXT NOT NULL,               -- password/OTP/correlator stripped or masked
  status_code        TEXT,
  created_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Optional 8th table, recommended: consent evidence is a compliance artifact
CREATE TABLE consent_log (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  kind       TEXT NOT NULL,                        -- SUBSCRIBE | CHARGE
  wording    TEXT NOT NULL,                        -- exact text shown
  amount_bdt INTEGER,
  channel    TEXT NOT NULL,                        -- web | ussd | sms
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

Additions vs v1: `sub_confirmed_at`, `simulated`, `paid_amount`, `balance_due`, `last_notification_at`, `internal_trx_id`, status CHECK, `consent_log`.

---

## 5. Applink client — one wrapper, corrected semantics

`server/src/applink/client.ts`:

```
post(service, body, acceptedCodes = []):
  url = requireEndpoint(service)                 // throws EndpointNotConfigured locally
  payload = { applicationId, password, ...body } // credentials injected here only
  res = fetch(url, { POST, headers, body: JSON.stringify(payload), signal: timeout(15s) })
  data = await res.json()                        // non-JSON => TransportError
  if (data.statusCode === 'S1000') return data
  if (acceptedCodes.includes(data.statusCode)) return data   // ONLY ['P1003'] on debit
  throw new ApplinkError(data.statusCode, data.statusDetail, service, data)
```

Wrappers: `sendSms`, `broadcastSms` (confirmation constant), `sendUssd`, `register`, `unregister`, `queryBase`, `getSubscriberChargingInfo` (reject empty or >10), `requestOtp`, `verifyOtp`, `startCharge`, `confirmCharge`, `queryBalance`. Charge wrappers never retry internally.

Retry policy: `E1601/E1602/E1603` and transport errors only, 3 attempts, exponential backoff + jitter. Never retry `E13xx`. Never retry the debit path at all.

---

## 6. CaaS unlock — corrected state machine

```
POST /api/billing/caas/initiate { reportId }
  1. require JWT
  2. amount = PRICE_TABLE[mode] from server config   // never from client
  3. externalTrxId = crypto.randomUUID()
  4. INSERT transactions(external_trx_id, report_id, amount_bdt, status='PENDING',
                         simulated = (mode === 'simulator'))   // BEFORE network
  5. startCharge({ externalTrxId, amount: "5.00", paymentInstrumentName:'Mobile Account',
                   subscriberId, Currency:'BDT' })
     P1003 -> UPDATE status='OTP_SENT', correlator=requestCorrelator,
              internal_trx_id=internalTrxId; return { correlatorRef: txId } // opaque ref, not correlator
     E13xx -> status='FAILED'; return the code's user message
     timeout -> status='UNKNOWN'; return "pending confirmation"
  6. Never call startCharge again for this report while PENDING/OTP_SENT/UNKNOWN exists.

POST /api/billing/caas/verify { txId, otp }
  1. load tx by external_trx_id (must be OTP_SENT, same user, not SETTLED)
  2. confirmCharge({ referenceNo: tx.correlator, otp, sourceAddress: user.msisdn })
     S1000 -> status='VERIFIED'; DO NOT unlock. Wait for notification.
     E1850 -> keep OTP_SENT, re-prompt (max 5 attempts, then FAILED)
     E1851 -> status='FAILED'; new debit only on explicit user restart (new externalTrxId)
     E1326 -> surface "insufficient balance"; status='FAILED'
     E1855 -> bug: wrong identifier; alert
     E1337 -> status stays; settle from notification
  3. Return "confirming" — the UI polls GET /api/reports/:id or waits for webhook.
```

Settlement (from `/webhooks/applink/caas/charging-notification`, and only there):

```
match on externalTrxId (unknown id -> log masked, ack 200, ignore)
dedupe on externalTrxId + statusCode (transactions.last_notification_at / dedupe store)
if paidAmount == amount_bdt && balanceDue == 0:
    status='SETTLED'; reports.unlocked=1
else if paidAmount > 0:
    status='PARTIAL'; do not unlock
else:
    status='FAILED'
ack S1000 immediately, process out of band
```

Reconciliation job — **missing from v1, required**:

```
every 5 min:
  rows = SELECT * FROM transactions
         WHERE status IN ('PENDING','OTP_SENT','UNKNOWN')
           AND updated_at < datetime('now','-5 minutes')
  for each row:
    // never re-debit. Resolve from notification/support only.
    if no notification after 30 min: status='UNKNOWN', alert ops, surface "contact support" in UI
nightly:
  SELECT users with stale sub_confirmed_at (older than 24h), batch <=10 MSISDNs,
  call getSubscriberChargingInfo, update sub_status; never on the request path
```

---

## 7. Subscription — corrected flow

1. Disclosure screen first: “BDT 15 per week, unlimited mocks. Reply STOP to unsubscribe.” Store the exact wording in `consent_log`.
2. `POST /api/billing/sub/start` → `register` (`action:"1"`), read `subscriptionStatus` from the body — `REGISTERED`/`TRIAL` means usable; `REG_PENDING` means wait for the notification. No benign duplicate code exists; a repeat register returning `REGISTERED` is success.
3. Returning users: JWT + `users.sub_status` only. No Applink call on login or page load.
4. STOP: `register` with `action:"0"`, then stop queued SMS for that user. Accept `STOP`/`UNSUB`/`OFF` over MO SMS too.
5. `GET /api/billing/sub/status` answers from the mirror and shows `sub_confirmed_at` freshness; it must not call Applink live.

---

## 8. OTP binding — hardened

| Control | Value |
|---|---|
| Validity | 5 minutes; expire server-side too |
| Verify attempts | 5 per `referenceNo`, then force a fresh request |
| Request rate limit | 3/hour per MSISDN, 10/hour per IP |
| `referenceNo` | server-side session only; never returned to the client, never in a URL |
| Logging | never log OTP or `referenceNo` |
| Binding | on `S1000`, store `msisdn` (opaque `tel:` value) and issue JWT; repeat OTP only on genuine re-verification (new device / changed number) |

---

## 9. Webhooks — corrected handler contract

Paths (register these exact five in the portal):

```
POST /api/applink/sms/receive
POST /api/applink/sms/report
POST /api/applink/ussd/receive
POST /api/applink/subscription/notify
POST /api/applink/caas/charging-notification
```

Every handler, in order:

1. IP allowlist check against Applink source ranges (ask support for the list) — reject quietly with 200.
2. Parse JSON; malformed → **still 200 S1000**, log the pattern, discard.
3. `redact(body, 'password')` before anything else can log it (subscriber notification carries your API password).
4. Schema validate (Zod). Unknown/missing fields → 200 S1000, discard.
5. Verify `applicationId` where present (MO SMS, USSD, subscription notification; **DLR and charging notification do not carry it**).
6. Dedupe: MO/`requestId`; DLR/`requestId+deliveryStatus`; USSD/`requestId`; sub/`subscriberId+status+timeStamp`; charge/`externalTrxId+statusCode`.
7. Enqueue (BullMQ/Redis or a `jobs` table + worker), return 200 S1000. No work inline.
8. Worker does DB writes, sends follow-up SMS, flips settlements.

USSD: sessions in SQLite (`ussd_sessions(session_id PK, node, msisdn, updated_at)`), TTL 120s, always echo the platform `sessionId`, terminate with `mt-fin`, plain ASCII ≤160 chars, reply in <1s.

---

## 10. Idempotency and SMS safety

- `sendSms`: `destinationAddresses: ["tel:88019XXXXXXXX"]` always an array; `encoding:"0"`; `deliveryStatusRequest:"1"` only when the DLR is consumed.
- Broadcast (`tel:all`) lives in its own function with an explicit confirmation argument; never reachable from request handlers.
- Bulk cohort invites: only to numbers with recorded consent; cap per cohort (e.g. 200); one SMS per invitee; never on a loop without throttle.
- MO `PM FEEDBACK <code> <tip>`: code = unguessable `share_code`; rate-limit 5/hour per sender per report; mark tips “unverified” in the UI; never echo tip text into an SMS/USSD screen unsanitised.

---

## 11. Security and privacy — concrete

| Item | Value / action |
|---|---|
| JWT | HS256, 64+ char secret, 7-day expiry, httpOnly/Secure/SameSite=Lax, same-origin |
| CSRF | SameSite=Lax + `Origin` header check on state-changing routes |
| Share codes | `nanoid(12)`, not derived from report id |
| Webhook paths | Add an unguessable segment (e.g. `/api/applink/x7f3k9/...`) as defence in depth; still not authentication |
| Audio lifecycle | Delete the Opus upload immediately after Gemini responds (memory storage, no disk write). State this in the privacy policy |
| Video | IndexedDB only; never upload. Note Safari's 7-day storage eviction |
| Logs | identifiers only (`requestId`, `sessionId`, `externalTrxId`, `internalTrxId`, `statusCode`); mask MSISDN to first 3/last 3; never OTP, `referenceNo`, `requestCorrelator`, password |
| Secrets | `server/.env` only; `${APPLINK_*}` never in client bundle; no `NEXT_PUBLIC_`/`VITE_` prefixes on Applink vars |
| TLS | On; if the chain fails on the VPS, supply the intermediate CA — never `rejectUnauthorized:false` / `verify=False` |
| Rate limits | OTP per number/IP (above); analyze endpoint 10/hour/user; billing endpoints 5/hour/user; USSD per session |
| Timeouts | Applink 15s, Gemini 30s, audio upload 60s |
| Retention | Reports 90 days; webhook logs 30 days; audio 0; video client-side only |
| Deletion | `DELETE /api/me` removes user, sessions, reports, transactions (keep anonymised ledger row for finance) |

---

## 12. Simulator — sandboxed

- `APPLINK_MODE=simulator` makes every Applink wrapper return canned responses from `server/src/applink/simulator.ts`; no network call.
- Every transaction created in this mode has `simulated=1`. Settlement only touches `simulated=1` rows; `reports.unlocked` flips but the report is badged “SIMULATED DEMO”.
- The simulator UI shows the exact wire JSON it would send and the response it returns, plus a masked webhook log — that is the judge-facing value.
- `POST /api/simulator/*` is refused when `SIMULATOR_ENABLED=false`; real transactions are never created or modified by it.
- Add a visible banner on Screen #6: “Simulator — no real charges.”

---

## 13. Revised build plan (P0 fixes folded in)

**Day 1** — provisioning request (all five APIs), VPS + Caddy + domain + TLS, `curl -4 https://api.ipify.org` on the VPS and register the IP, monorepo scaffold, correct env template, clone skill into `.applink/`, verify `validate caas-otp-generation` and `validate sms-send`, mock at 8089, Gemini model/version check with one real Opus clip.

**Day 2 (Tier 1)** — Dev 1: calibration + HolisticLandmarker + MediaRecorder (feature-detect MIME; test on Android Chrome and iPhone Safari) + IndexedDB + Opus + silence detection. Dev 2: Screens 1–3 + 6, in-page unlock, timeline pins. Dev 3: SQLite (corrected DDL), Gemini analyzer + Zod, OTP + JWT (same-origin), CaaS two-step + notification settlement + reconciliation job, Pocket SMS, simulator sandbox.

**Day 3 (Tier 2)** — Screen 4 (trendline, countdown, cron reminder on the VPS), Screen 5 (cohort + consented invites), MO SMS (`PM TIPS`, `PM FEEDBACK`), SQLite USSD menu.

**Day 4** — live SIM test (OTP, BDT 5 debit, BDT 15/week, DLR, MO, USSD), iPhone/Android pass, deploy, verify simulator and settlement on the public URL, record backup demo, finalise deck.

Green gates before demo:
- [ ] `query-base` returns `S1000` from the production host (proves credentials + egress IP)
- [ ] Cookie survives reload on the production domain on desktop + iPhone
- [ ] `mock-applink` run: zero `BAD` lines; `/fail/` and `/variant/` handled
- [ ] Duplicate charging notification: still one SETTLED row, no double unlock
- [ ] Partial payment (`balanceDue ≠ 0`): no unlock
- [ ] Simulator unlock leaves no `simulated=0` row
- [ ] Reconciliation job leaves no row stuck > 30 min
- [ ] `STOP` opt-out stops queued SMS
- [ ] No password/OTP/correlator in any log line

---

## 14. Corrected guardrails (v1 had 6; these 8 stay)

1. Never trust `res.ok` — branch on `statusCode` (`S1000`, `P1003`).
2. `destinationAddresses` is always an array.
3. Persist `externalTrxId` before debit; retry verification against the same `requestCorrelator`; never re-run generation.
4. Exact casing: `Currency:"BDT"`, amount as a string, `baseSize` string → integer at the boundary.
5. Strip `password` from callback payloads before any log/queue.
6. USSD sessions in SQLite (shared, TTL 120s), echo the platform `sessionId`, end with `mt-fin`.
7. **Settle only on the charging notification, comparing `paidAmount` and `balanceDue`; reconcile stuck charges on a schedule, never by re-debiting.**
8. **Acknowledge every webhook 200 + `S1000` first; dedupe on the documented key; do work out of band.**

---

## 15. File map (corrected)

```
pitchmirror-pro/
├── .applink/                          # cloned skill (gitignored)
├── AGENTS.md                          # references .applink/AGENTS.md
├── docs/architecture-corrected.md     # this file
├── client/                            # React 19 + Vite + TS
│   ├── public/models/holistic_landmarker.task
│   ├── public/wasm/
│   └── src/{vision,screens,store}/
└── server/                            # Express + TS + SQLite
    ├── .env / .env.example
    └── src/
        ├── config.ts                  # fail-loud startup, endpoint map
        ├── applink/{client.ts,types.ts,simulator.ts}
        ├── ai/{analyze.ts,prompt.ts,schema.ts}
        ├── routes/{auth,sessions,billing,cohorts,reports,simulator}.ts
        ├── webhooks/applink/{sms-mo,sms-dlr,ussd,subscription,caas}.ts
        ├── jobs/{reconcile.ts,reminders.ts,subscription-sync.ts}
        ├── db/{schema.sql,index.ts}
        └── middleware/{auth,rateLimit,verifySourceIp}.ts
```

---

## 16. Acceptance check (maps to the skill's port checklist)

1. One config module reads env; missing credentials stop boot.
2. Unset endpoint throws locally, no request sent.
3. One `toTelAddress()` helper; grep finds `tel:` nowhere else.
4. Success decided by `statusCode`; every body a map of strings; mock prints zero `BAD`.
5. `P1003` pending, `requestCorrelator` persisted, ledger row stays open.
6. Explicit timeout on every call.
7. Retries only on transient codes; debit path has none.
8. `externalTrxId` persisted before first charge call; no re-generation on retry.
9. All five webhooks return 200 `S1000` for valid, malformed, wrong-app and duplicate payloads.
10. Callback work happens after the response, in a real background mechanism.
11. USSD store shared and expiring.
12. Logs carry identifiers, never secrets/PII.
13. TLS verification on.
```
