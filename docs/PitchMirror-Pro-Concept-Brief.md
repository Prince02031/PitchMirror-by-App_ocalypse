# PitchMirror Pro — Concept Brief

> **One-liner:** Bangladesh's first carrier-billed AI Interview, Viva & IELTS Speaking Coach — combining privacy-first on-device body-language vision, Banglish-aware speech & content AI, and seamless Banglalink Applink micro-billing & SMS coaching.
>
> **Hackathon Alignment:** AppQuest 2.0 · Theme 2 (*Human Potential, Health & Society*) · Category 05 (*EdTech & Future of Work* · UN SDG 4 & 8)

---

## 1. The Real-World Problem

Every year, millions of Bangladeshi university students, fresh graduates, and job seekers walk into high-stakes oral evaluations — **thesis/project vivas, bank/corporate/tech job interviews, IELTS Speaking tests, and startup/club pitches** — completely under-rehearsed.

- **No honest, objective feedback:** Friends say *"bhalo hoyeche"* instead of catching nervous swaying, poor eye contact, 180-WPM rushing, or filler words (`"umm"`, `"actually"`, `"mane"`).
- **Global AI tools are inaccessible in Bangladesh:** Tools like Yoodli, ELSA Speak, and FinalRound AI charge **USD 15–49/month on international credit cards**, which ~98% of Bangladeshi students do not have — and nobody wants a BDT 2,500/month subscription just for one viva next Tuesday.
- **Institutions drown in manual screening:** University career centers, IELTS institutes, and campus HR teams spend hours screening hundreds of candidates for basic spoken clarity and confidence.

---

## 2. Target Userbase (Medium-to-Large Market)

1. **University Students & Fresh Graduates (B2C):** Thesis defenses, course presentations, campus club interviews, and corporate MTO / software engineering interviews.
2. **IELTS Speaking Candidates (B2C — High Spend):** 100,000+ Bangladeshis per year already spending BDT 25,000+ on IELTS exams and coaching.
3. **University Career Centers, IELTS Institutes & HR/BPO Recruiters (B2B2C):** Running structured mock-viva cohorts or first-round spoken readiness screening.

---

## 3. End-to-End User Experience

1. **Pick a Real Mode & Prompt:** Choose **Thesis Viva**, **Job Interview** (Tech / Bank / Corporate), **IELTS Speaking Part 2**, or **Startup Pitch** — or paste a custom question or job description.
2. **3-Second Smart Calibration:** Look at the camera lens, then screen center, then down at notes. This prevents false *"looking away"* flags caused by different laptop or phone camera angles.
3. **60-Second Live Practice Run:**
   - **On-Device Vision (MediaPipe Face + Pose + Hands):** Runs 100% locally in the browser (**video never leaves the user's device**) to track eye-contact stability, posture/fidgeting, and open vs. frozen hand gestures.
   - **Real Speech & Content Analysis:** Captures a lightweight (~250 KB) Opus audio clip plus browser Web Audio pace/pause telemetry, analyzed by multimodal AI (Gemini) for an **accurate verbatim transcript**, **real English & Banglish filler-word timestamps** (`umm`, `uhh`, `actually`, `mane`), words per minute, STAR-structure score, and an exact **"Say This Instead" rewrite**.
4. **Instant Preview → Seamless Carrier Unlock:**
   - The user immediately sees their **Overall Readiness Score (e.g., 68/100)** and top headline stat for free.
   - To unlock the full **Interactive Timestamped Replay & AI Coaching Breakdown**, they either pay **BDT 5–10 once via Banglalink CaaS** (2-step OTP from mobile balance) OR activate a **BDT 15/week Placement / IELTS Prep Pass** via **Applink Subscription**.
5. **Interactive Timestamped Replay:** Clicking any red timeline pin (`0:14 Looked away`, `0:27 3.1s awkward pause`, `0:38 "umm" cluster`, `0:49 Confident gesture`) seeks directly to that exact second in the local browser video playback — paired with the AI's rewritten answer.
6. **Pre-Interview "Outside-the-Room" Support:**
   - Users can set their actual viva/interview date and time. One hour beforehand, PitchMirror sends a crisp **1-SMS Pocket Cheat-Sheet** with their top 2 personal fixes — readable even offline with mobile data turned off while sitting outside the interview room.
   - Users can also share a scorecard link with a mentor/senior or complete a **Cohort Challenge** assigned by a career club or recruiter.

---

## 4. Seamless Applink Integration

| Applink API | Exact Role in PitchMirror Pro | Why It Is Realistic (Not Forced) |
| :--- | :--- | :--- |
| **CaaS** *(2-step OTP + Charging Notification)* | **BDT 5–10 pay-per-mock** unlock for a single full AI Coaching Report | Cardless micro-billing for crunch-time students the night before a viva or interview; settles cleanly via charging notification |
| **Subscription** *(Register / Unregister / Notification / Local Mirror)* | **BDT 15/week "Placement / IELTS Pass"** (unlimited mocks + multi-session trend tracking) | Matches real 1–4 week interview/IELTS prep cycles; clear BDT disclosure and 1-step `STOP` opt-out |
| **SMS** *(MT, MO & Delivery Reports)* | (1) **Pocket Cheat-Sheet SMS** after a mock and 1h before a real interview (DLR-verified); (2) **MO SMS `PM TIPS`** to pull top 3 personal fixes anytime; (3) **MO SMS `PM FEEDBACK <code> <tip>`** so busy mentors/seniors can text feedback straight into a student's dashboard; (4) **Cohort Invite SMS** from career clubs/recruiters | Students waiting outside viva halls/offices read SMS without opening a web app; busy mentors reply in 10 seconds via SMS |
| **OTP** *(Request & Verify)* | One-time SIM binding for **Verified Readiness Scorecards** & Cohort entries | Prevents fake/duplicate entries in campus/recruiter cohorts; app uses its own session afterward (never abuses OTP for every login) |
| **USSD** *(Zero-Data Companion — Bonus Channel)* | Dial `*code#` outside the interview hall to view **your own** last session's Top 3 fixes, draw a quick mental-rehearsal prompt, or manage your pass (`Subscribe` / `Unsubscribe`) | Tied directly to the user's actual CV/speech history rather than generic trivia; core app still runs 100% live on the 4 APIs above if USSD provisioning lags |

---

## 5. Business Model & Viability

- **B2C Micro-Transactions (High Volume):**
  - **Pay-per-report (CaaS):** BDT 5–10 per deep AI scorecard and rewrite.
  - **Weekly Prep Pass (Subscription):** BDT 15/week unlimited mocks (renews only while prepping, easy `STOP` opt-out).
- **B2B2C Institutional Licensing (Higher Margin):**
  - **University Career Centers & IELTS Coaching Institutes:** BDT 5,000–15,000/month cohort dashboards to assign mock vivas or speaking tests and track student readiness before real interviews.
  - **Campus Hiring / BPO Screening:** Pay-per-candidate verified spoken-communication shortlist.
- **Banglalink Alignment:** Turns zero-card student demand into high-frequency BDT CaaS and recurring Subscription revenue share on Banglalink's network, with organic campus virality as students share score improvements and cohort links.

---

## 6. Clean Scope for a 1-2-1 Build Timeline (No Bloat)

**Timeline:** 1 Day Planning · 2 Days Heavy Build · 1 Day Testing, Live Verification & Submission

**Single lean codebase (6 focused screens):**

1. **Landing & Mode Picker:** Viva / Job Interview / IELTS / Pitch selector + Banglalink OTP verification.
2. **Live Practice Arena:** 3-second smart calibration + on-device MediaPipe Face/Pose/Hands + Opus audio capture.
3. **Report & Replay Screen:** Free preview → Applink CaaS/Subscription unlock → timestamped local video replay + AI rewrite + *"Send Pocket Cheat-Sheet SMS"*.
4. **Progress Dashboard:** Multi-session trendline, scheduled interview countdown, and subscription status/opt-out control.
5. **Cohort / Recruiter Screen:** Create a 1-question challenge link, send SMS invites, and view the candidate readiness table.
6. **Built-In Phone Simulator & Webhook Log:** Lets judges test SMS/USSD/CaaS flows live on the deployed URL even without a whitelisted Banglalink SIM.

**Explicitly kept out of MVP:** Cloud video storage/streaming (video stays in-browser for speed and privacy), custom ML model training, and complex multi-tier enterprise billing.

