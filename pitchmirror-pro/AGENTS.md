# PitchMirror Pro — Agent Instructions

Read and strictly follow `.applink/AGENTS.md` for every Banglalink AppLink endpoint,
`statusCode` check, CaaS idempotency rule, webhook contract and go-live requirement.
If `.applink/` is missing, clone it first:

```bash
git clone https://github.com/hSenidMobileCPaaS/Applink-as-a-Skill .applink
```

Non-negotiable rules for this project:

1. Never hardcode `applicationId` or `password`. They live in `server/.env` only, read through `server/src/config.ts`, validated at startup.
2. AppLink is called from the backend only. Never from `client/`.
3. Branch on `statusCode`, never on the HTTP status. `S1000` success, `P1003` pending.
4. A charge is two calls. `POST /caas/direct/debit` sends an OTP (`P1003`); `POST /caas/otp/verify` moves the money; the charging notification settles it.
5. `externalTrxId` is persisted before the debit call. A failed verification is retried against the same `requestCorrelator`; generation is never re-run.
6. Webhooks acknowledge `200 S1000` first, deduplicate, and strip the subscriber notification's `password` before logging.
7. One env var per provisioned service (`APPLINK_*_URL`). An unset endpoint refuses locally.
