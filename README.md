<div align="center">

# PitchMirror Pro

**Bangladesh's privacy-first AI interview, viva and IELTS speaking coach.**
On-device vision · carrier-billed on Banglalink · video never leaves the browser.

[![React](https://img.shields.io/badge/React-19.3-61DAFB?logo=react&logoColor=black&style=flat-square)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?logo=typescript&logoColor=white&style=flat-square)](https://www.typescriptlang.org)
[![Node](https://img.shields.io/badge/Node-20%2B-339933?logo=node.js&logoColor=white&style=flat-square)](https://nodejs.org)
[![Banglalink AppLink](https://img.shields.io/badge/Banglalink-AppLink-F16724?style=flat-square)](https://dev.applink.com.bd)

Built for **AppQuest 2.0** · Theme 2: Human Potential, Health & Society · UN SDG 4 & 8

<img src="pitchmirror-pro/docs/screens/01-landing.jpg" alt="PitchMirror Pro landing screen" width="720" />

</div>

---

## Repository layout

| Path | What it is |
|---|---|
| [`pitchmirror-pro/`](pitchmirror-pro/) | The application — React client + Express/SQLite server |
| [`pitchmirror-pro/README.md`](pitchmirror-pro/README.md) | **Full setup, architecture, API and deployment guide** |
| [`pitchmirror-pro/BUILD_LOG.md`](pitchmirror-pro/BUILD_LOG.md) | Build history, fixes and verification evidence |
| [`docs/`](docs/) | Corrected architecture document (Markdown + Word, generated from the original PDF) |
| [`.agents/skills/applink/`](.agents/skills/applink/) | Third-party Applink skill package (proprietary; not part of the app) |

## Run it in 4 steps

```bash
cd pitchmirror-pro/server
npm install
cp .env.example .env          # Windows: Copy-Item .env.example .env
# set APPLINK_APP_ID, APPLINK_PASSWORD, JWT_SECRET, APPLINK_MODE=mock
npm run dev                   # API on http://localhost:4000
```

```bash
cd pitchmirror-pro/client
npm install
npm run dev                   # UI on http://localhost:5173
```

Open <http://localhost:5173>, enter a Banglalink-format number (`01988123456`), and use the
OTP shown in the modal. Everything works in mock mode with no carrier account.

Full documentation — features, screenshots, architecture diagram, environment table,
AppLink contract, webhooks, testing and deployment — is in
**[pitchmirror-pro/README.md](pitchmirror-pro/README.md)**.

## Screens

<table>
  <tr>
    <td width="50%"><img src="pitchmirror-pro/docs/screens/02-practice.jpg" alt="Practice arena" /><br /><sub>Practice — on-device vision + recording</sub></td>
    <td width="50%"><img src="pitchmirror-pro/docs/screens/03-report.jpg" alt="Report screen" /><br /><sub>Report — score, replay, unlock</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="pitchmirror-pro/docs/screens/04-progress.jpg" alt="Progress dashboard" /><br /><sub>Progress — trendline, reminders, pass</sub></td>
    <td width="50%"><img src="pitchmirror-pro/docs/screens/05-cohorts.jpg" alt="Cohorts screen" /><br /><sub>Cohorts — consented invites, leaderboard</sub></td>
  </tr>
</table>

## Notes

- Mock mode is the default; live Applink traffic needs real provisioning and a static
  egress IP. See the [configuration table](pitchmirror-pro/README.md#configuration).
- The Applink skill in `.agents/` is a proprietary third-party package with its own licence;
  it is used for its contract tooling and is not part of the application code.
- App analysis currently runs locally. Gemini wiring is on the
  [roadmap](pitchmirror-pro/README.md#limitations--roadmap).
