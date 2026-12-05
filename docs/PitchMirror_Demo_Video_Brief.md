# PitchMirror — Full Product Demo Brief

> **Use this brief to create a 90-second 16:9 product demo video.**
> Show the real working app. Do not invent screens, metrics, or claims. Use the storyboard, voiceover, and technical notes below.

---

## 1. Project snapshot

**Name:** PitchMirror
**Category:** AI interview and IELTS speaking coach
**Market:** Bangladesh, Banglalink subscribers
**Status:** Hackathon prototype. Mock mode by default. Live AppLink traffic is not production-validated.
**Tagline:** “Speak with poise. Get honest feedback.”
**Core promise:** Practice spoken answers, get measurable feedback, and receive a polished rewrite by SMS.

**Target users**

- University students preparing for job interviews.
- Fresh graduates practising behavioural/STAR answers.
- IELTS candidates practising Parts 1–3.
- Users who code-switch between English and Bangla.

**Core differentiators**

- Local camera analysis. Video never leaves the device.
- Banglish-aware filler detection.
- Per-answer AI STAR review.
- Honest IELTS scoring with off-topic and insufficient-answer caps.
- Carrier billing through Banglalink AppLink.
- Polished rewrite delivered by SMS.

---

## 2. What the product does

### Home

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

### Question sources

- **Predefined set** — fixed practice run.
- **AI-generated set** — describe role/topics, get custom questions from free OpenRouter models.
- AI is optional. Predefined questions always work.

### Live interview

- Camera + microphone.
- Live gaze and posture estimates from MediaPipe.
- Pacing, pause, and filler tracking.
- Browser transcript.
- Live STAR cues.
- Bangla filler words `mane`, `ashole`, `aita` appear in Bangla script.
- Camera can be denied; the user may continue mic-only. Gaze and posture are then not scored.

### Report

- Readiness score.
- Rubric breakdown.
- Per-question STAR evaluation.
- Missing STAR beats and rewrite hints.
- Timeline pins for pauses and gestures.
- Local video replay from IndexedDB.
- Original transcript.
- Polished rewrite delivered only by SMS.
- Share code for mentor feedback.
- Unlock via BDT 5 CaaS charge or BDT 15 weekly pass.
- Free preview stays locked until unlocked.

### Progress

- Best score.
- Average speaking pace.
- Practice streak with a 7-day strip.
- Readiness chart.
- Real interview target countdown.
- One-hour pre-interview SMS reminder.
- Mentor/peer SMS tips.
- Weekly pass status.

### Mentor SMS loop

- Report has a share code, shown as `FF297CBD482F`.
- Mentor texts:

```text
PM FEEDBACK FF297CBD482F Slow down the opening and add one metric.
```

- Inbound SMS webhook stores the tip.
- Tip appears in the Progress mentor card.
- `PM TIPS` returns quick fixes.
- `STOP PM` opts out.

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

## 3. End-to-end demo simulation

Use one clean sample answer so the report, STAR review, and SMS look credible.

### Sample answer to speak

> “At my last project, I owned the suggestion feature end to end. Mane, I started by researching what users wanted and writing the requirements. Then I designed the solution, coordinated with engineering and design, and managed the build and testing. As a result, we launched on time and the feature reached two thousand users in the first month.”

This gives:

- a real answer, not a question echo
- a result with a number
- one Bangla filler (`mane`) to demonstrate Banglish detection
- a clean polished SMS rewrite

### Full demo path

1. Open `http://localhost:5173`.
2. Home shows both arena cards.
3. Click **Job and Behavioural Interview**.
4. Choose **Predefined set**.
5. Briefing opens. Click **Enable camera & mic**.
6. Click **Start Job Interview**.
7. 15-second prep appears. Let the timer run briefly.
8. Response stage begins. Speak the sample answer.
9. Show:
   - Browser transcript filling.
   - Gaze/Posture live values.
   - Bangla filler line showing `মানে`.
   - STAR cue row.
10. Click **Stop & report**.
11. Report opens:
    - Readiness score.
    - Rubric breakdown.
    - Per-question STAR card.
    - Timeline pins.
12. Show locked report state:
    - Original transcript locked.
    - Unlock options: BDT 5 or Weekly Pass.
13. Unlock with weekly pass for the demo.
14. Report shows:
    - Local video replay.
    - Timeline pins.
    - Original spoken delivery.
    - “Polished rewrite sent by SMS only.”
15. Click **Text me the pocket sheet**.
16. Open Simulator.
17. Show incoming SMS from `21213` containing the polished rewrite.
18. Show MO composer and `PM FEEDBACK` flow.
19. Open Progress.
20. Show best score, average pace, streak, chart, target countdown.
21. End on the tagline.

---

## 4. 90-second storyboard

| Time | Visual | Action | Voiceover |
|---|---|---|---|
| 0:00–0:06 | Home, logo, hero | Hold | “Interviews reward structure. Most practice tools only count words.” |
| 0:06–0:14 | Two arena cards | Hover/press Job card | “PitchMirror rehearses the real thing: Job Interview or IELTS Speaking.” |
| 0:14–0:22 | Briefing | Enable camera, start | “Choose predefined or AI-generated questions. Then speak.” |
| 0:22–0:36 | Live run | Speak sample answer; show transcript, gaze, Bangla fillers | “It watches delivery locally, transcribes your answer, and catches Banglish fillers like mane.” |
| 0:36–0:46 | Report | Scroll readiness, rubric, STAR | “After every answer, STAR is scored separately. Missing beats are called out.” |
| 0:46–0:58 | Locked report → unlock | Show paywall, weekly pass | “Unlock a report with BDT 5, or take the weekly pass.” |
| 0:58–1:08 | Report replay + SMS button | Replay a pin, click SMS | “Your video stays on your device. Your polished rewrite arrives by SMS.” |
| 1:08–1:18 | Progress | Show best score, pace, streak, chart | “Track your best score, speaking pace, and practice streak.” |
| 1:18–1:26 | Simulator/Mentor | Show polished SMS, PM FEEDBACK | “Mentors can text feedback. The app turns it into coaching.” |
| 1:26–1:30 | Closing | Logo/tagline | “PitchMirror. Speak with poise. Get honest feedback.” |

### 90-second voiceover

> “Interviews reward structure. Most practice tools only count words.
> PitchMirror rehearses the real thing: Job Interview or IELTS Speaking.
> Choose predefined or AI-generated questions. Then speak.
> It watches delivery locally, transcribes your answer, and catches Banglish fillers like mane.
> After every answer, STAR is scored separately. Missing beats are called out.
> Unlock a report with BDT five, or take the weekly pass.
> Your video stays on your device. Your polished rewrite arrives by SMS.
> Track your best score, speaking pace, and practice streak.
> Mentors can text feedback, and the app turns it into coaching.
> PitchMirror. Speak with poise. Get honest feedback.”

---

## 5. Two-minute extension

Add these scenes if the video is 120 seconds:

### IELTS scene

- Open IELTS Speaking.
- Show Part 1/Part 2/Part 3.
- Mention:
  - AI content review.
  - Relevance and coherence.
  - Off-topic or short answers are capped.
  - Estimated band is not official.

### Banglish scene

- Speak:

```text
Mane, ashol e, aita was the problem.
```

- Show only those three words in Bangla.
- Mention custom filler list: mane, ashole, aita.

### AppLink scene

- Show Simulator tabs: SMS / Consent / MO SMS.
- Show webhook inspector.
- Mention:
  - OTP SIM binding.
  - CaaS two-step charge.
  - Weekly pass.
  - Carrier billing.
  - Four callbacks.

---

## 6. Technical appendix

### Architecture

```text
React SPA
  ├─ Browser speech recognition
  ├─ MediaPipe vision
  ├─ IndexedDB video
  └─ HTTPS API
        │
        ▼
Express API
  ├─ JWT sessions
  ├─ Rule-based scoring
  ├─ OpenRouter AI
  ├─ SQLite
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

### AI

- Question generation: `OPENROUTER_API_KEY`.
- STAR evaluation and polished rewrite: `OPENROUTER_EVAL_API_KEY`.
- Separate keys so one free quota is not shared.
- Free models only.
- If AI fails:
  - rule-based STAR still runs
  - report still works
  - SMS falls back to delivery summary

### Privacy

- Video and MediaPipe analysis stay in the browser.
- Transcript text is sent to AI only when AI review is enabled.
- Browser speech recognition may use the browser’s speech service.
- No API keys in the client.

### Persistence

- SQLite: users, sessions, reports, transactions, cohorts, consent, SMS logs, webhook logs.
- Zustand localStorage: app state.
- IndexedDB: local video.

### Current limitations

- Practice estimate, not an official IELTS score.
- AI quality depends on free-model availability.
- Live AppLink requires provisioned endpoints, shortcode, and allowlisted egress IP.
- Mock mode is the default.
- No automated test suite yet.

---

## 7. Rules for the video

Do say:

- “Practice estimate.”
- “Mock mode.”
- “Free models.”
- “Video stays on device.”
- “Polished rewrite by SMS.”

Do not say:

- “Official IELTS score.”
- “Production-ready carrier billing.”
- “Guaranteed AI accuracy.”
- “Video is uploaded.”
- “All AI is local.”
- “Works without microphone permission.”

### Visual style

- 1920×1080, 16:9.
- Cream, terracotta, emerald palette.
- Baloo 2 headings, Nunito body.
- Use real cursor movement, not fake UI.
- Highlight one element at a time.
- Keep on-screen captions short.
- No fake metrics; use the sample answer and real app output.
