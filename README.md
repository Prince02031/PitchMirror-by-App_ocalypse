# PitchMirror Pro — Team App_ocalypse (AppQuest 2.0)

Carrier-billed AI Interview, Viva & IELTS Speaking Coach for Bangladesh, built on Banglalink **Applink** APIs (CaaS, Subscription, SMS, OTP, and USSD).

- Concept brief: [`docs/PitchMirror-Pro-Concept-Brief.md`](docs/PitchMirror-Pro-Concept-Brief.md) ([PDF](docs/PitchMirror-Pro-Concept-Brief.pdf))

---

## Local Setup: Install `Applink-as-a-Skill`

`Applink-as-a-Skill` is proprietary to hSenid Mobile Solutions and is intentionally **excluded from this repository** (`.agents/` and `AGENTS.md` are git-ignored). Each teammate should install it locally before coding or running the local Applink mock server:

### Antigravity / Workspace Skill (recommended for this repo)
```bash
git clone https://github.com/hSenidMobileCPaaS/Applink-as-a-Skill .agents/skills/applink
```

### Claude Code
```text
/plugin marketplace add hSenidMobileCPaaS/Applink-as-a-Skill
/plugin install applink@applink
```

### Gemini CLI
```bash
gemini extensions install https://github.com/hSenidMobileCPaaS/Applink-as-a-Skill
```

### Cursor / Codex / Copilot / Other Agents
Follow the setup instructions for your editor at [hSenidMobileCPaaS/Applink-as-a-Skill](https://github.com/hSenidMobileCPaaS/Applink-as-a-Skill).

### Verify Local Mock Server (optional)
Once cloned into `.agents/skills/applink`, you can run hSenid's validating mock server locally:
```bash
node .agents/skills/applink/scripts/mock-applink.mjs
```

---

## Environment Variables
- Never commit `.env` or real Applink credentials (`APPLINK_APP_ID`, `APPLINK_PASSWORD`).
- Copy `.env.example` to `.env` once backend scaffolding is added and fill in your local values.

---

## Disclosure (AppQuest 2.0)
- **Built during AppQuest 2.0** by Team App_ocalypse.
- **Reference tooling:** [Applink-as-a-Skill](https://github.com/hSenidMobileCPaaS/Applink-as-a-Skill) by hSenid Mobile Solutions is used locally as API reference and mock-testing tooling; none of its files are committed to this repository.
- **AI tools:** AI coding assistants are used during development and all generated code is reviewed and tested by the team.

