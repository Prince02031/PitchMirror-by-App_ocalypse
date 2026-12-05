# PitchMirror — 2-Minute Product Demo Brief

> **Use this brief to create a 2-minute 16:9 product demo video.**
> Show the real working app. Do not invent screens, metrics, or claims.
> The product is now one role-based app: individual practice + institution workspace.

---

## 1. Introduction

### The problem

Spoken English is still screened by hand in Bangladeshi universities and hiring teams. Students get polite feedback instead of a rubric. Most interview tools score words, not structure, and the good ones cost USD 15–49 per month with a card most students do not have. Career centres also need mentor oversight, but raw learner video should not be shared with the whole institution.

### The product

PitchMirror is one app with two workspaces:

- **For myself** — an individual learner practises Job Interview or IELTS Speaking, gets a scored report, and unlocks it with Banglalink carrier billing.
- **For institution** — an admin creates a workspace, invites learners and mentors with one-use links, and a mentor reviews the full report only after the learner shares it.

### Why it is different

- Local camera analysis and local video for individual practice.
- Institution learners can share a private server copy of the video with assigned mentors.
- Banglish-aware filler detection.
- Per-answer AI STAR review.
- Honest IELTS scoring with off-topic and insufficient-answer caps.
- Carrier billing through Banglalink AppLink for individuals.
- Mentor full-report review: video, transcript, metrics, STAR, IELTS and feedback.
- Polished rewrite delivered by SMS.

### What this 2-minute demo proves

1. The individual loop works: arena → live run → scored report → unlock → SMS rewrite.
2. Both question sources work: a fixed predefined set and optional AI-generated questions.
3. The institution loop works: invite → join → share → mentor review → learner feedback → revoke.
4. Privacy is split correctly: individual video stays local; shared institution video is a private server copy.

### Demo status and claims

**Status:** Hackathon prototype. Mock AppLink mode by default. Firebase institution sign-in is configured. Live carrier traffic is not production-validated.

**Tagline:** “Speak with poise. Get honest feedback.”

**Core promise:** Practise spoken answers, get measurable feedback, and let a mentor review the full report when the learner chooses to share it.

**Target users**

- University students and fresh graduates preparing for behavioural/STAR interviews.
- IELTS candidates practising Parts 1–3.
- Users who code-switch between English and Bangla.
- Career centres, bootcamps and university cohorts that need mentor review.

---

## 2. What the product does now

### Workspace chooser

The landing page starts with:

```text
Choose your workspace
For myself  |  For institution
```

The app navigation is hidden on the chooser. It appears only after choosing **For myself**. Institution screens are chromeless and use **Change workspace** to return.

### For myself

Two practice arenas:

1. **Job and Behavioural Interview**
   - 3 competencies.
   - 15 seconds preparation + 90 seconds answer.
   - STAR structure.
2. **IELTS Speaking**
   - Part 1: four short questions.
   - Part 2: 60-second preparation + 120-second talk.
   - Part 3: three discussion questions.

Each card opens a briefing with rubric, run shape, and question source.

### Question sources: predefined vs AI

Every arena setup screen shows two paths. **Predefined set** is the default and works offline.

| | Predefined set | AI-generated set |
|---|---|---|
| What it is | A fixed, curated three-question run | Custom questions generated from a role/topic brief |
| Network | None | OpenRouter free models |
| Speed | Instant | A few seconds |
| Best for | Repeatable drills, demos, offline practice | Role-specific practice and fresh prompts |
| Failure mode | Always available | Falls back to predefined/rule-based questions if AI fails |
| Privacy | No prompt leaves the device | The role/topic text is sent to OpenRouter when used |

**Demo beat — show both, record one**

1. Open the Job Interview setup screen.
2. Hover **Predefined set**:
   - Caption: `Path 01 · fixed three-question interview`
   - Voiceover: “Start with a repeatable set. No network needed.”
3. Hover **AI-generated set**:
   - Caption: `Path 02 · describe the role, get custom questions`
   - Voiceover: “Or describe the role and let free models generate a fresh set.”
4. For the main recorded run, choose **Predefined set**. It is deterministic and keeps the demo tight.
5. Optional AI cutaway, 5–7 seconds:
   - Click **AI-generated set**.
   - Enter: `Final-year CSE student applying for a backend internship. Focus on teamwork, debugging and ownership.`
   - Click **Generate with free AI**.
   - Show the generated questions.
   - Say: “Free models only. If they fail, the predefined bank still works.”
   - Return to **Predefined set** for the recorded answer.

**On-screen text**

```text
Predefined set
Fixed three-question interview
No network · repeatable

AI-generated set
Describe the role
Free models · optional
```

Do not imply that AI is required. The demo must work with predefined questions alone.

### Live interview

- Camera + microphone.
- Live gaze and posture estimates from MediaPipe.
- Pacing, pause, and filler tracking.
- Browser transcript.
- Live STAR cues.
- Bangla filler words `mane`, `ashole`, `aita` appear in Bangla script.
- Camera can be denied; the user may continue mic-only. Gaze and posture are then not scored.

### Individual report

- Readiness score.
- Rubric breakdown.
- Per-question STAR evaluation.
- Missing STAR beats and rewrite hints.
- Timeline pins for pauses and gestures.
- Local video replay from IndexedDB.
- Original transcript.
- Polished rewrite delivered by SMS.
- Unlock via BDT 5 CaaS charge or BDT 15 weekly pass.
- Free preview stays locked until unlocked.

### Progress

- Best score.
- Average speaking pace.
- Practice streak with a 7-day strip.
- Readiness chart.
- Real interview target countdown.
- One-hour pre-interview SMS reminder.
- Weekly pass status.
- Carrier billing and session history side by side.

The old **Mentor & peer SMS tips** card was removed from Progress. Inbound `PM FEEDBACK` rows are still stored server-side, but the card is not part of the current UI.

### For institution

Institution sign-in uses Firebase:

- Google sign-in.
- Email-link sign-in.

Phone OTP is also available as a fallback.

Admin flow:

```text
Sign in → create institution → People
→ Invite learner or Invite mentor
→ copy one-use link/code
```

Institution page shows:

- Gradient hero with institution name.
- Stat tiles: People, Learners, Mentors, Shared.
- People list with role-coloured avatars.
- One-use invite links and codes.
- Remove controls for non-self members.
- One hidden default cohort per institution.

Mentor flow:

```text
Shared reports → open report
→ video, transcript, metrics, STAR, IELTS
→ write feedback
```

Learner flow:

```text
Join with invite link → practise
→ share report and video
→ see mentor feedback on the report
→ revoke sharing
```

Privacy split:

- Individual video stays in the browser.
- Institution learner video uploads only after the learner shares a report.
- Shared video is a private server disk copy, streamed with authentication.
- Mentors see only assigned cohort reports.
- Admins see aggregates and People, not raw reports or video.

### Mentor SMS loop

The backend still supports:

- Report share code.
- Mentor texts:

```text
PM FEEDBACK FF297CBD482F Slow down the opening and add one metric.
```

- Inbound SMS webhook stores the tip.
- `PM TIPS` returns quick fixes.
- `STOP PM` opts out.

Do not show a Progress SMS-tip card: it is currently removed.

### Simulator

Mock-only judge environment:

- SMS thread.
- Consent/CaaS charge.
- MO SMS composer.
- Webhook inspector.
- Copy cJSON/cURL.
- Simulated subscription and charge state.
- Hidden automatically in live mode.

### Carrier integration

Seven outbound AppLink calls:

1. OTP request
2. OTP verify
3. SMS send
4. Subscription register
5. Subscription unregister
6. CaaS debit
7. CaaS OTP verify

Four inbound callbacks:

1. SMS received
2. SMS delivery report
3. Subscription notification
4. Charging notification

USSD is intentionally not included.

---

## 3. Demo setup before recording

Use two browser profiles or one profile with a clean sign-out between scenes.

**Profile A — individual**

- A clean account with no active weekly pass.
- One new practice run ready to record.
- Unlock with the weekly pass for speed.

**Profile B — institution**

- Institution already created: `Rafat's Academy`.
- Admin signed in with Google, email link or phone OTP.
- One mentor account ready: `rafatulislam005@gmail.com`.
- One learner account ready: `rafatulislam@iut-dhaka.edu`.
- Learner has one report ready but **not yet shared**, so the share action is visible.
- Mentor and learner already joined through invite links.
- Keep People visible for the admin shot.

If recording live invite acceptance, pre-generate one fresh learner link.

---

## 4. Sample answer

> “At my last project, I owned the suggestion feature end to end. Mane, I started by researching what users wanted and writing the requirements. Then I designed the solution, coordinated with engineering and design, and managed the build and testing. As a result, we launched on time and the feature reached two thousand users in the first month.”

This gives:

- a real answer, not a question echo
- a result with a number
- one Bangla filler (`mane`) for Banglish detection
- a clean polished SMS rewrite

---

## 5. Opening hook options

Pick one. Do not stack all three.

**Option A — recommended, 12 seconds**

> “You can memorise an answer. You cannot fake structure under pressure.
> PitchMirror rehearses the real thing, then shows you exactly what a mentor would see.”

On screen:

```text
Job Interview · IELTS Speaking
Individual practice + institution mentor review
```

**Option B — problem-led, 12 seconds**

> “Most interview tools count words. Mentors need structure, evidence and delivery.
> PitchMirror scores all three, then lets a mentor review the full report.”

**Option C — institution-led, 12 seconds**

> “Career centres review spoken English by hand.
> PitchMirror gives every learner a private rehearsal room and every mentor the full report.”

Use Option A for the general demo. Use Option C if the audience is university faculty or career centres.

---

## 6. 2-minute storyboard

| Time | Visual | Action | Voiceover |
|---|---|---|---|
| 0:00–0:08 | Workspace chooser | Hold on the title and two circles | “Interviews reward structure. You can memorise an answer, but you cannot fake structure under pressure.” |
| 0:08–0:19 | For myself + question sources | Show arena cards, then hover predefined and AI cards | “PitchMirror rehearses the real thing: Job Interview or IELTS. Pick a fixed predefined set, or describe a role and let free models generate custom questions.” |
| 0:19–0:33 | Live run | Enable camera, speak the sample answer; show transcript, gaze, `মানে` | “Then speak. It watches delivery locally, transcribes your answer, and catches Banglish fillers like mane.” |
| 0:33–0:44 | Report | Scroll readiness, rubric, STAR; unlock weekly pass | “Every answer gets a STAR score, missing beats, and a readiness score.” |
| 0:44–0:52 | Report replay + SMS | Replay a pin; click “Text me the pocket sheet” | “Your individual video stays on your device. Your polished rewrite arrives by SMS.” |
| 0:52–1:00 | Progress | Show best score, pace, streak, chart, billing | “Track your best score, speaking pace, and practice streak.” |
| 1:00–1:12 | Institution admin | For institution → admin hero, stat tiles, People, Invite learner | “For institutions, admins create a workspace and invite learners or mentors with one-use links.” |
| 1:12–1:22 | Learner share | Learner opens report, clicks Share report and video | “The learner practises, then chooses when to share the report and a private video copy.” |
| 1:22–1:34 | Mentor report | Mentor queue → full report; video, transcript, STAR; write feedback | “The mentor sees the full report: video, transcript, delivery metrics, STAR and IELTS.” |
| 1:34–1:42 | Learner feedback | Learner opens report, sees mentor feedback | “Feedback lands on the learner’s report, not in a separate inbox.” |
| 1:42–1:50 | Privacy + revoke | Show Stop sharing; admin aggregates; no raw video | “Sharing is revocable. Admins see aggregates, not learner video.” |
| 1:50–2:00 | Closing | Logo/tagline | “PitchMirror. Speak with poise. Get honest feedback.” |

**Extra question-source shots if time allows**

- 3-second cutaway: AI setup text.
- 3-second cutaway: generated questions.
- 2-second caption: `Free models · optional · deterministic fallback`.

Do not remove the predefined-set line. It is the guaranteed path.

---

## 7. 2-minute voiceover

> “Interviews reward structure. You can memorise an answer, but you cannot fake structure under pressure.
> PitchMirror rehearses the real thing: Job Interview or IELTS Speaking.
> Pick a fixed predefined set, or describe a role and let free models generate custom questions.
> Then speak. It watches delivery locally, transcribes your answer, and catches Banglish fillers like mane.
> Every answer gets a STAR score, missing beats, and a readiness score.
> Your individual video stays on your device. Your polished rewrite arrives by SMS.
> Track your best score, speaking pace, and practice streak.
> For institutions, admins create a workspace and invite learners or mentors with one-use links.
> The learner practises, then chooses when to share the report and a private video copy.
> The mentor sees the full report: video, transcript, delivery metrics, STAR and IELTS.
> Feedback lands on the learner’s report, not in a separate inbox.
> Sharing is revocable. Admins see aggregates, not learner video.
> PitchMirror. Speak with poise. Get honest feedback.”

---

## 8. Full demo path

### Individual

1. Open `http://localhost:5173`.
2. Choose **For myself**.
3. Click **Job and Behavioural Interview**.
4. **Predefined set** is selected by default. Confirm the card says **Fixed three-question interview**.
5. Optional AI cutaway:
   - Click **Change question source** if needed.
   - Click **AI-generated set**.
   - Enter: `Final-year CSE student applying for a backend internship. Focus on teamwork, debugging and ownership.`
   - Click **Generate with free AI**.
   - Show the generated questions.
   - Say: “Free models only. If they fail, predefined questions still work.”
   - Return to **Predefined set** for the recorded run.
6. Briefing opens. Click **Enable camera & mic**.
7. Click **Start Job Interview**.
8. Let the 15-second prep run briefly.
9. Speak the sample answer.
10. Show:
    - Browser transcript filling.
    - Gaze/Posture live values.
    - Bangla filler line showing `মানে`.
    - STAR cue row.
11. Click **Stop & report**.
12. Report opens:
    - Readiness score.
    - Rubric breakdown.
    - Per-question STAR card.
    - Timeline pins.
13. Show locked report state.
14. Unlock with weekly pass.
15. Show local replay, transcript, polished rewrite note.
16. Click **Text me the pocket sheet**.
17. Open Simulator and show the polished SMS.
18. Open Progress and show best score, pace, streak, chart, billing.

### Question-source shot list

| Shot | Screen | Caption |
|---|---|---|
| 1 | Job setup, both path cards | `Two ways to practise` |
| 2 | Predefined card hovered | `Predefined set · fixed three questions · no network` |
| 3 | AI card hovered | `AI-generated set · describe the role` |
| 4 | AI context form filled | `Role + focus → custom questions` |
| 5 | Generated questions visible | `Free models · optional · fallback stays ready` |

Use shots 1–3 in the main 2-minute cut. Add 4–5 only if the edit has room.

### Institution

19. Choose **Change workspace → For institution**.
20. Sign in with Google, email link or phone OTP.
21. Show admin hero, stat tiles and People.
22. Click **Invite learner**; show link/code and Copy buttons.
23. Switch to the learner profile.
24. Open the invite link or enter the code; join.
25. Learner opens the prepared report.
26. Click **Share report and video**.
27. Switch to the mentor profile.
28. Open **Shared reports → report**.
29. Show video, transcript, metrics, STAR, IELTS.
30. Write feedback; click **Send feedback**.
31. Switch back to learner; open the report; show mentor feedback.
32. Click **Stop sharing with mentors**.
33. Return to admin; show People and aggregate stats.

Keep cuts tight. Do not show dead time, loading spinners, or repeated sign-ins.

---

## 9. Technical appendix

### Architecture

```text
React SPA
  ├─ Browser speech recognition
  ├─ MediaPipe vision
  ├─ IndexedDB video (individual)
  ├─ Firebase Auth (institution)
  └─ HTTPS API
        │
        ▼
Express API
  ├─ JWT sessions
  ├─ Rule-based scoring
  ├─ OpenRouter AI
  ├─ SQLite
  ├─ Institution roles, invites, shares
  ├─ Private disk video + Range streaming
  ├─ Scheduler jobs
  └─ AppLink client
        │
        ▼
Banglalink AppLink
  ├─ OTP
  ├─ SMS
  ├─ Subscription
  └─ CaaS
```

### AI and question sources

**Predefined set**

- Curated question bank shipped with each arena.
- No network call, no model dependency.
- Deterministic pacing for demos and repeatable practice.
- Default choice on the setup screen.

**AI-generated set**

- The learner describes the role, topic or focus.
- The server asks free OpenRouter models for a fresh set.
- Models are tried in a fallback chain; a retired free model does not break the run.
- Generated questions are shown before the run starts.
- No chat history is persisted.
- Optional only: the predefined bank always remains available.

**Keys and fallback**

- Question generation: `OPENROUTER_API_KEY`.
- STAR evaluation and polished rewrite: `OPENROUTER_EVAL_API_KEY`.
- Separate keys so one free quota is not shared.
- Free models only.
- If AI fails:
  - predefined questions still work
  - rule-based STAR still runs
  - report still works
  - SMS falls back to the delivery summary

### Privacy

- Individual video and MediaPipe analysis stay in the browser.
- Institution learner video uploads only after an explicit share.
- Shared video is a private server disk copy, not a public URL.
- Mentors need an active cohort assignment and an active share.
- Revoking a share blocks report and video access immediately.
- Admin does not get raw learner reports or video.
- Transcript text is sent to AI only when AI review is enabled.
- Browser speech recognition may use the browser’s speech service.
- No API keys in the client.

### Persistence

SQLite stores:

- users, sessions, reports, transactions
- orgs, org members, invites, cohorts
- mentor assignments, report shares, mentor views
- mentor feedback, video assets
- consent, SMS logs, webhook logs

Other storage:

- Zustand localStorage: app state
- IndexedDB: individual video
- `server/data/videos`: private shared video, 150 MB limit, 90-day retention

### Current limitations

- Practice estimate, not an official IELTS score.
- AI quality depends on free-model availability.
- Live AppLink requires provisioned endpoints, shortcode, and allowlisted egress IP.
- Mock mode is the default.
- Institution seat plans and invoicing are stored/handled manually.
- Invite links are one-use and expire after 14 days.
- Progress SMS-tips card is currently hidden; `PM FEEDBACK` rows still store server-side.
- No automated test suite yet.

---

## 10. Rules for the video

Do say:

- “Practice estimate.”
- “Mock mode.”
- “Free models.”
- “Individual video stays on device.”
- “Shared institution video is a private server copy.”
- “Polished rewrite by SMS.”
- “One-use invite link.”
- “Admins see aggregates, not raw learner video.”

Do not say:

- “Official IELTS score.”
- “Production-ready carrier billing.”
- “Guaranteed AI accuracy.”
- “Video never leaves the device” without qualifying individual vs institution.
- “All AI is local.”
- “Works without microphone permission.”
- “Mentor SMS tips card” as a current UI feature.

### Design system — match the real app

Use the actual PitchMirror UI tokens. Do not restyle the product for the video.

**Palette**

| Token | Hex | Use |
|---|---|---|
| Surface | `#FAF6EE` | Page background |
| Surface 2 | `#F4EFE5` | Quiet panels, inputs |
| Ink | `#1A1C1B` | Headings and body |
| Muted | `#5A4138` | Secondary text |
| Primary | `#A33900` | Brand orange, selected states |
| Primary bright | `#CC4900` | Gradient top, hover |
| Primary soft | `#FFDBCE` | Chips, avatar fills |
| Primary depth | `#7F2D05` | Solid button bottom edge |
| Accent | `#006948` | IELTS, success, mentor role |
| Accent soft | `#85F8C4` | Ready badges, mint cards |
| Line | `#E2BFB2` | Thin borders |

**Typography**

- Workspace chooser: **Bricolage Grotesque**, 700–800, tight tracking.
- App headings: **Baloo 2**, 800.
- Body and labels: **Nunito**, 600–800.
- Scores, WPM, codes, timers: **JetBrains Mono**.
- Do not use default Arial, Inter or generic SaaS type in overlays.

**Shape and depth**

- Cards: 24–28 px radius, 2 px white border, 5–7 px solid bottom shadow.
- Primary buttons: pill shape, orange gradient, darker solid bottom edge, press-down state.
- Chips: pill, 10–11 px, extrabold, warm border.
- Inputs: soft `surface-2` fill, rounded 12–16 px, no harsh outline.
- No flat gray boxes. Use warm cream surfaces and white cards.
- No pure black. Use ink `#1A1C1B`.

**Workspace chooser**

- Centered composition on cream with soft sage and peach glows.
- Two circles: 172 px desktop, 132 px mobile.
- Selected circle: orange fill, white icon, 3D bottom edge, dashed outer ring.
- Unselected circle: warm white, thin line border, soft shadow.
- Dotted connector between circles.
- Large pill CTA, 62 px tall, with arrow circle.
- Underline accent under the word “workspace”.

**Individual workspace**

- Arena cards: peach gradient for Job, mint gradient for IELTS.
- Thick white inner border, coloured outer border, 7 px bottom shadow.
- Icon in a solid orange or emerald circle with its own bottom edge.
- Report cards: white, rounded, soft shadow; mint accent for unlocked, peach/danger for original delivery.
- Progress: cream cards, emerald readiness chart, billing card with peach gradient and chunky CTA.

**Institution workspace**

- No app nav. Brand-only header.
- Gradient hero panel with building mark, institution name, role chip.
- Four stat tiles: People, Learners, Mentors, Shared.
- People rows with role-coloured avatar circles and compact role labels.
- Dashed invite panel with large mono code and copy buttons.
- Keep the page minimal: no cohort, seat or SMS-tip cards.

**Motion**

- Hover: 180 ms lift.
- Press: move down 3–5 px and collapse the bottom shadow.
- Page changes may use the circular reveal already in the app.
- Respect reduced motion.
- On screen, use real cursor movement. Do not fake UI animations.

**Video framing**

- 1920×1080, 16:9, 30 or 60 fps.
- Keep browser chrome out unless needed to prove it is real.
- Use 100–125% UI zoom; never stretch or warp the app.
- Lower thirds: cream pill, orange dot, ink text, Nunito.
- Captions: 28–34 px Nunito, high contrast, 80 px safe margin.
- Highlight one element at a time with a soft orange ring or cursor.
- No neon, no dark mode, no generic blue SaaS gradients.

**Cover frame**

- Cream background with a soft sage glow on the right and peach glow on the left.
- PM mark and PitchMirror wordmark top-left.
- Title: “Speak with poise. Get honest feedback.” in Bricolage Grotesque.
- Two large circles below: orange **For myself**, warm white **For institution**.
- Small footer: `Individual practice · Institution mentor review`.

**Scene look**

| Scene | Design |
|---|---|
| Workspace chooser | Full-bleed cream + sage glow, circles centred |
| Arena cards | Peach and mint cards, 3D bottom edges |
| Live run | App UI only, live metrics, no fake overlays |
| Report | White cards on cream, readiness dial, mono metrics |
| Progress | Emerald chart, cream cards, billing peach |
| Institution | Chromeless, gradient hero, stat tiles, People |
| Closing | Cream background, PM mark, tagline in Baloo 2 |
