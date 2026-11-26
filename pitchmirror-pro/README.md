# pitchmirror-pro

PitchMirror Pro — carrier-billed AI interview / viva / IELTS speaking coach.
AppQuest 2.0, Theme 2, UN SDG 4 & 8. Banglalink AppLink, charged in BDT.

Corrected architecture: `../docs/pitchmirror-architecture-corrected.md`
Word version: `../docs/PitchMirror_Pro_Architecture_Corrected_v2.docx`

Build history, fixes and verification: `BUILD_LOG.md`.

Applink rules and endpoint contracts: `.applink/AGENTS.md` (clone the skill into `.applink/`).

## Layout

```
client/   React 19 + Vite + TypeScript SPA
server/   Express + TypeScript + SQLite API (also serves the five AppLink webhooks)
```

## Quick start

```bash
# terminal 1
cd server && npm run dev

# terminal 2
cd client && npm run dev
```

Client proxies `/api` and `/webhooks` to `http://localhost:4000`.
