# Session notes — 2026-11-27 — full read of C:\applink\.agents

Agent: OpenCode + GLM-5.3. Read all 105 files under `C:\applink\.agents\skills\applink\` (only `assets\` images skipped). Findings below.

## What the project is

"Applink as a Skill" (hSenid Mobile Solutions, proprietary, use-only licence). Not an application — an agent skill package teaching AI coding agents the exact contract of Applink, hSenid Mobile's Bangladesh telco platform on the Banglalink network (JSON over HTTPS, charging in BDT only). 11 outbound endpoints, 5 callbacks, 30 status codes (S1000 + 29). Nothing invented — sourced from the official TAP API docs on dev.applink.com.bd.

Core problem it solves: agents integrate Applink wrong without the contract — Applink returns HTTP 200 for errors; `P1003` on `/caas/direct/debit` means OTP sent, not charged; retrying a failed verification by re-running generation double-charges a real person; every request value must be a JSON string; `destinationAddresses` must be an array.

## Layer-by-layer contents

### Root manifests (8)
- `package.json` — applink-skill 1.0.0, private, UNLICENSED, zero deps, node >=18; scripts: test, conformance, mock, sync, check.
- `plugin.yaml` (Hermes), `opencode.json` (instructions = ./AGENTS.md), `gemini-extension.json` (contextFileName AGENTS.md), `.claude-plugin/plugin.json` + `marketplace.json`, `.codex-plugin/plugin.json`, `.qoder-plugin/plugin.json`.

### Entry points + generated rules
- `AGENTS.md` — single source of truth. 7 generated copies (banner "Generated from AGENTS.md by scripts/sync-rules.mjs. Do not edit directly."): `.agents/rules`, `.windsurf/rules`, `.clinerules`, `.kiro/steering`, `.qoder/rules`, `.github/copilot-instructions` — byte-identical (same SHA256) — plus `.cursor/rules/applink.mdc` (mdc frontmatter). CI fails on drift.
- `SKILL.md` — Claude Code / Agent SDK entry: six non-negotiable rules, service map, call shape, 13 traps.
- `CLAUDE.md` — one rule: never add AI Co-Authored-By trailer to commits.
- `docs/agent-support.md` — 20-agent support matrix, 4 tiers (Plugin / Skills / Rules / Context).

### catalog/applink-api.json (contract as data)
Top-level keys: $schema, catalogVersion 1.0.0, source, platform, operators, baseUrls, conventions, services, callbacks, statusCodeClasses (6: success, pending, configuration, client, user-state, transient), statusCodes (30), practices (21: 6 critical, 9 high, 6 medium).
- 11 services: sms-send, ussd-send, subscription-register, subscription-unregister, subscription-query-base, subscription-charging-info, otp-request, otp-verify, caas-otp-generation (movesMoney, idempotencyKey externalTrxId), caas-otp-verify (movesMoney, key referenceNo), caas-query-balance (provisioning-confirmed).
- 5 callbacks: sms-mo (dedupe requestId), sms-dlr (requestId + deliveryStatus), ussd-receive (requestId), subscription-notification (subscriberId + status + timeStamp), charging-notification (externalTrxId + statusCode).

### tools/ (offline CLI, no deps, no network, no credentials)
- `catalog.mjs` (639 lines): loader, findEntry, buildPayload, validatePayload (types, enums, tel: checks, amount regex, subscriberIds <=10, Currency vs currency, wrongFields with Levenshtein "did you mean", case-sensitivity), toCurl, interpretResponse (success / pending / partial / processed-not-in-desired-state / failure / not-applink), search (weighted), SIGNATURES (10 symptom regexes), diagnose.
- `applink.mjs` (639 lines): 13 commands — list, show, search, curl, validate, response, code, diagnose, practices, checklist, reference, platform, help; --json on all.

### references/ (13 guides)
1. getting-started — portals, Wizard vs API, Limited Production whitelist (E1343), first call = Base Size.
2. sms — MT send, MO receive, delivery report (7 statuses, accept SMPP spellings DELIVRD etc.); Bangla UCS-2 70 chars/part.
3. ussd — mo-init/mo-cont platform-set, mt-init/mt-cont/mt-fin app-set; echo sessionId; mt-fin closes; ASCII 160 chars; session store TTL ~2 min shared across instances.
4. subscription — register/unregister decided on subscriptionStatus (no benign duplicate codes); baseSize string; charging info <=10 MSISDNs; subscriber notification carries password; OTP 5-minute validity; identity-and-sessions doctrine (own session + local mirror, zero Applink calls on login/page-load).
5. caas — two-step OTP charge: debit -> P1003 + requestCorrelator -> verify (referenceNo = correlator) -> charging notification settles (paidAmount, balanceDue, TotalAmount capital T). E1337 never re-roll externalTrxId.
6. coverage — what does NOT exist: LBS, IVR, getStatus, IP-echo, single-step debit. 7 documented inconsistencies table. Extension pattern.
7. callbacks — ack first, idempotent, never trust body (IP allowlist is strongest control), strip password, always 200, log for tracing.
8. status-codes — 6 handling classes with retry policy; TRANSIENT = E1318, E1319, E1341, E1601, E1602, E1603.
9. security — per-host secret mechanisms table; per-stack TLS "never do this" + intermediate-CA fixes; consent evidence.
10. production-checklist — 9 sections, ~80 items + failure-signature table.
11. any-stack — seven components (config, address normaliser, transport helper, status classifier, wrappers, callback endpoints, state stores); per-stack serializer trap table (10 languages); acceptance checklist.
12. implementation-playbook — 3 entry points (greenfield / mid-build / retrofit), 5 flow recipes (A keyword opt-in, B web OTP, C USSD menu, D two-step charge, E returning user).
13. curl-reference — generated (1,752 lines), every endpoint as runnable curl, all 5 callbacks with replay curls. Never hand-edit.

### skills/ (7 task skills)
applink, applink-scaffold, applink-callbacks, applink-review (critical/high/medium checklists), applink-debug (failure-signature table), applink-golive (9 sections, PASS/FAIL/CANNOT VERIFY), applink-help.

### commands/ (7 slash commands, TOML)
Each embeds the core rules in its prompt: applink, applink-scaffold, applink-review, applink-callbacks, applink-debug, applink-golive, applink-help.

### templates/ (6 language ports, 20 files)
All: same env vars, 15s timeout, S1000/P1003 branching, toTelAddress + maskAddress, broadcast guard ("I_HAVE_VERIFIED_THIS_GOES_TO_ALL_SUBSCRIBERS"), charge = startCharge + confirmCharge (never retried), subscriptionStatus prefix compare, callback ack-first + dedupe + password strip.
- typescript: 5 files, only port with wire types.ts; loopback-only plain-HTTP guard; assertChargingConfigured pair check (shared only with Python); Next.js routes.
- python: stdlib urllib; format_amount rejects float; FastAPI BackgroundTasks.
- java: Java 17 HttpClient, Jackson, Spring @Async; no CaaS pair assertion.
- go: stdlib; context.Context; bounded job chan 1024; 1 MiB body cap.
- php: cURL, strict_types; Dedupe/Session/JobQueue interfaces only (FPM has no shared process).
- csharp: Dictionary payload to dodge web-default camel-casing; Channel bounded 1024 + BackgroundService; no password-strip code (warn only).
- .env.example: 2 credentials + 10 commented URL vars; CaaS debit+verify pair mandatory together; balance URL stays commented until support confirms.

### scripts/ (7)
- mock-applink.mjs: loopback mock port 8089; validates every body; /fail, /fail-E<code>, /variant (bare numbers + unknown field), /timeout (20s); GET /__report; exit 1 on any BAD.
- smoke-test.sh + .ps1: live checks, branch on statusCode; --with-charge starts a real charge; --with-sms sends real SMS.
- test-callbacks.sh: valid, SMPP-spelling, malformed, empty, wrong-app, missing-field, oversized, partial-payment, duplicate payloads — all must 200 S1000.
- sync-rules.mjs: AGENTS.md -> 7 rule copies, --check for CI.
- build-curl-reference.mjs: catalog -> 13-curl-reference.md, --check.

### tests/ + CI
- catalog.test.js (926 lines): closed surface (exactly 11 + 5), 30 codes only, foreign codes rejected (E1351 E1356 E1379 E1378 E1406 E1367), every sample self-validates, repo-wide credential scan, no codegen file may exist, .env.example limited to 12 vars.
- packaging.test.js (535 lines): 7 manifests valid, TEMPLATE_LANGUAGES = 6 languages x config/client/callbacks, no template disables TLS, no foreign-telco identifiers (ideamart, Dialog, Sri Lanka, LKR), all CLI commands run --json, list = 16 entries.
- mock.test.js: mock returns exact samples; BAD -> E1312 naming the field.
- conformance/run.mjs + 6 drivers: builds each template as shipped (go build, javac -Werror, php -l, dotnet build -warnaserror), runs every wrapper against mock scenarios sample/variant/fail, asserts typed errors on fail, exact 31-digit requestCorrelator, all 11 services reached, zero BAD. --require-all makes missing toolchain a failure.
- ci.yml: 4 jobs — test (node 18/20/22), conformance (node 24, python 3.12, go, java 21, php 8.3, dotnet 8, Jackson 2.17.2), consistency (sync checks + manifests + bash -n + CLI smoke), secrets (grep scan).

### Governance
LICENSE proprietary (use-only; integration code you produce is yours). CONTRIBUTING: no external PRs; issues are the contribution path; catalog is source of truth. SECURITY: rotate-first leak procedure. .gitignore: .env, *.pem, *.key. .gitattributes: LF on *.sh, CRLF on *.ps1. GitHub issue forms: api-correction, bad-guidance, agent-support.

## Verdict

One self-consistent product: catalog data as single source, CLI + curl reference generated from it, docs written against it, tests enforcing every claim, 20+ agent adapters generated from one AGENTS.md. Nothing invents platform behavior; docs-vs-spec inconsistencies are called out, not hidden.
