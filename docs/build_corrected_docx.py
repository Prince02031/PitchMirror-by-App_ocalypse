# Build the corrected PitchMirror Pro architecture document (.docx)
from pathlib import Path
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

OUT = Path(r"C:\applink\docs\PitchMirror_Pro_Architecture_Corrected_v2.docx")
FIG = Path(r"C:\applink\docs\figures")

ORANGE = RGBColor(0xF1, 0x67, 0x24)
DARK = RGBColor(0x1F, 0x23, 0x28)
GRAY = RGBColor(0x5A, 0x60, 0x66)
LIGHT_FILL = "FDEBE2"
CODE_FILL = "F4F4F4"


def shade_paragraph(p, fill):
    pPr = p._p.get_or_add_pPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    pPr.append(shd)


def shade_cell(cell, fill):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    tcPr.append(shd)


def set_cell_text(cell, text, bold=False, size=9.5, color=None, mono=False):
    cell.text = ""
    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(2)
    p.paragraph_format.space_after = Pt(2)
    run = p.add_run(text)
    run.bold = bold
    run.font.size = Pt(size)
    if color:
        run.font.color.rgb = color
    if mono:
        run.font.name = "Consolas"
        run._element.rPr.rFonts.set(qn("w:eastAsia"), "Consolas")


def add_code(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(8)
    p.paragraph_format.left_indent = Cm(0.2)
    shade_paragraph(p, CODE_FILL)
    lines = text.strip("\n").split("\n")
    for i, line in enumerate(lines):
        run = p.add_run(line)
        run.font.name = "Consolas"
        run._element.rPr.rFonts.set(qn("w:eastAsia"), "Consolas")
        run.font.size = Pt(8.5)
        run.font.color.rgb = RGBColor(0x2A, 0x2A, 0x2A)
        if i < len(lines) - 1:
            run.add_break()


def add_table(doc, headers, rows, widths=None):
    t = doc.add_table(rows=1, cols=len(headers))
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    hdr = t.rows[0].cells
    for i, h in enumerate(headers):
        set_cell_text(hdr[i], h, bold=True, size=9, color=DARK)
        shade_cell(hdr[i], LIGHT_FILL)
    for row in rows:
        cells = t.add_row().cells
        for i, val in enumerate(row):
            if isinstance(val, tuple):
                text, bold = val
            else:
                text, bold = val, False
            set_cell_text(cells[i], str(text), bold=bold, size=9)
    if widths:
        for row in t.rows:
            for i, w in enumerate(widths):
                row.cells[i].width = Cm(w)
    return t


def bullet(doc, text, bold_lead=None):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.space_after = Pt(2)
    if bold_lead:
        r = p.add_run(bold_lead)
        r.bold = True
        p.add_run(text)
    else:
        p.add_run(text)


def h1(doc, text):
    p = doc.add_heading(text, level=1)
    for r in p.runs:
        r.font.color.rgb = ORANGE
        r.font.size = Pt(15)
    p.paragraph_format.space_before = Pt(18)
    p.paragraph_format.space_after = Pt(6)


def h2(doc, text):
    p = doc.add_heading(text, level=2)
    for r in p.runs:
        r.font.color.rgb = DARK
        r.font.size = Pt(11.5)
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(3)


def para(doc, text, size=10.5, color=None, space_after=6, italic=False):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(space_after)
    r = p.add_run(text)
    r.font.size = Pt(size)
    r.italic = italic
    if color:
        r.font.color.rgb = color
    return p


def figure(doc, path, caption):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run().add_picture(str(path), width=Cm(16.4))
    c = doc.add_paragraph()
    c.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = c.add_run(caption)
    r.italic = True
    r.font.size = Pt(8.5)
    r.font.color.rgb = GRAY
    c.paragraph_format.space_after = Pt(10)


doc = Document()

# Page + base styles
for s in doc.sections:
    s.page_width = Cm(21.0)
    s.page_height = Cm(29.7)
    s.left_margin = Cm(1.9)
    s.right_margin = Cm(1.9)
    s.top_margin = Cm(1.7)
    s.bottom_margin = Cm(1.7)

style = doc.styles["Normal"]
style.font.name = "Calibri"
style.font.size = Pt(10.5)
style.font.color.rgb = DARK

doc.core_properties.title = "PitchMirror Pro — Full Design Workflow, Tech Stack & System Architecture (Corrected v2)"
doc.core_properties.author = "PitchMirror Pro — AppQuest 2.0"
doc.core_properties.subject = "AppQuest 2.0, Theme 2, Category 05 (UN SDG 4 & 8)"

# Footer
footer_p = doc.sections[0].footer.paragraphs[0]
footer_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
fr = footer_p.add_run("PitchMirror Pro  |  Corrected Architecture v2  |  Page ")
fr.font.size = Pt(8)
fr.font.color.rgb = GRAY
run = footer_p.add_run()
fld = OxmlElement("w:fldChar"); fld.set(qn("w:fldCharType"), "begin"); run._r.append(fld)
run = footer_p.add_run()
instr = OxmlElement("w:instrText"); instr.set(qn("xml:space"), "preserve"); instr.text = " PAGE "; run._r.append(instr)
run = footer_p.add_run()
fld = OxmlElement("w:fldChar"); fld.set(qn("w:fldCharType"), "end"); run._r.append(fld)

# ---------------- COVER ----------------
kick = doc.add_paragraph()
kick.alignment = WD_ALIGN_PARAGRAPH.CENTER
kr = kick.add_run("APPQUEST 2.0  •  THEME 2: HUMAN POTENTIAL, HEALTH & SOCIETY  •  CATEGORY 05 (UN SDG 4 & 8)")
kr.font.size = Pt(8.5)
kr.bold = True
kr.font.color.rgb = ORANGE

title = doc.add_paragraph()
title.alignment = WD_ALIGN_PARAGRAPH.CENTER
tr = title.add_run("PitchMirror Pro")
tr.font.size = Pt(34)
tr.bold = True
tr.font.color.rgb = DARK
title.paragraph_format.space_before = Pt(18)
title.paragraph_format.space_after = Pt(2)

sub = doc.add_paragraph()
sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
sr = sub.add_run("Full Step-by-Step Design Workflow, Complete Tech Stack & System Architecture")
sr.font.size = Pt(13)
sr.font.color.rgb = DARK
sub.paragraph_format.space_after = Pt(8)

tag = doc.add_paragraph()
tag.alignment = WD_ALIGN_PARAGRAPH.CENTER
gr = tag.add_run("Privacy-First On-Device Vision (HolisticLandmarker)  |  Gemini Structured AI  |  All 5 Banglalink AppLink APIs")
gr.font.size = Pt(9.5)
gr.font.color.rgb = GRAY
tag.paragraph_format.space_after = Pt(4)

ver = doc.add_paragraph()
ver.alignment = WD_ALIGN_PARAGRAPH.CENTER
vr = ver.add_run("Version 2 — corrected against the Applink API contract (service ids, endpoints, ports, env names, settlement, reconciliation)")
vr.font.size = Pt(8.5)
vr.italic = True
vr.font.color.rgb = ORANGE
ver.paragraph_format.space_after = Pt(14)

# Highlight boxes 2x2
boxes = doc.add_table(rows=2, cols=2)
boxes.alignment = WD_TABLE_ALIGNMENT.CENTER
data = [
    ("PRIVACY MODEL", "Zero-Video Upload · 30 FPS Local IndexedDB"),
    ("VISION + AI", "HolisticLandmarker + Gemini Structured JSON"),
    ("TELCO STACK", "All 5 AppLink APIs: CaaS · Sub · SMS · OTP · USSD"),
    ("DELIVERY PLAN", "6 Focused Screens · 1-2-1 Tiered Sprint"),
]
for idx, (label, value) in enumerate(data):
    cell = boxes.rows[idx // 2].cells[idx % 2]
    cell.text = ""
    p = cell.paragraphs[0]
    r = p.add_run(label)
    r.bold = True
    r.font.size = Pt(8)
    r.font.color.rgb = ORANGE
    p2 = cell.add_paragraph()
    r2 = p2.add_run(value)
    r2.bold = True
    r2.font.size = Pt(10)
    shade_cell(cell, "FFF6F1")

# ---------------- 01 ----------------
h1(doc, "01  Product Overview, Market Problem & Business Model")
para(doc, "PitchMirror Pro is Bangladesh's first carrier-billed AI Interview, Viva, and IELTS Speaking Coach. "
          "It solves three structural gaps: (1) students receive polite 'bhalo hoyeche' feedback instead of objective "
          "eye-contact, posture, pace, and English/Banglish filler diagnostics; (2) global AI tools like Yoodli, "
          "ELSA Speak, and FinalRound AI require USD 15-49/month international credit cards that ~98% of Bangladeshi "
          "students lack; and (3) university career centers, IELTS institutes, and HR/BPO teams waste hours on manual "
          "first-round spoken screening.")

add_table(doc,
          ["Target Segment", "Pricing & AppLink Channel", "Value Delivered"],
          [
              [("University Students & Fresh Grads (B2C)", True),
               "BDT 5-10 / report (CaaS)",
               "Cardless impulse unlocks the night before a thesis viva, course presentation, club interview, or MTO/SWE interview."],
              [("IELTS Speaking Candidates (B2C)", True),
               "BDT 15 / week (Subscription)",
               "Targets 100,000+ Bangladeshis/year already spending BDT 25,000+ on IELTS prep; delivers 4-pillar estimated Band Score breakdowns."],
              [("Career Centers & IELTS Institutes (B2B2C)", True),
               "BDT 5,000-15,000 / month",
               "Cohort dashboards to assign 1-question mock vivas or speaking prompts and monitor cohort readiness."],
              [("Campus Hiring & BPO Screening (B2B2C)", True),
               "Pay-per-candidate shortlist",
               "SIM-verified spoken-communication leaderboards saving HR teams hours of manual phone screening."],
          ],
          widths=[4.6, 4.4, 8.2])

# ---------------- 02 ----------------
h1(doc, "02  Full Step-by-Step Design Workflow (Steps 1-8)")
para(doc, "PitchMirror Pro operates across six lean screens connected by an eight-step execution pipeline. Raw webcam "
          "video stays strictly inside browser IndexedDB while a compact audio clip (~250 KB Opus) and vision telemetry "
          "drive a single-call multimodal AI coaching flow and seamless Banglalink carrier billing.")

figure(doc, FIG / "page2_0.png",
       "Figure 1: Complete 8-step PitchMirror Pro user and system workflow across all 6 screens, including the 30-second AI Follow-Up Drill loop.")

h2(doc, "Step 1 — Onboarding, Mode Selection & One-Time OTP Binding (Screen #1: Landing & Mode Picker)")
bullet(doc, " The user picks Thesis Viva, Job Interview (Tech / Bank / Corporate), IELTS Speaking Part 2, or Startup Pitch — or pastes a custom viva question or job description.", "Mode & Prompt Setup:")
bullet(doc, " To unlock Verified Readiness Scorecards and Cohort entries, the user enters their Banglalink MSISDN (019/014). The backend normalizes it to tel:88019XXXXXXXX, calls POST /otp/request, and verifies the 5-minute code via POST /otp/verify.", "One-Time SIM Binding:")
bullet(doc, " Upon statusCode === \"S1000\", SQLite binds the SIM and the server sets an httpOnly JWT cookie. Returning users never repeat OTP: their Prep Pass state is read from the local subscription mirror (users.sub_status, updated by the subscription notification), never by calling Applink on the login path.", "JWT Returning-User Session:")

h2(doc, "Step 2 — 3-Second Smart Gaze & Posture Calibration (Screen #2: Live Practice Arena)")
bullet(doc, " An on-screen visual cue guides the user to look for 1 second each at the camera lens, screen center, and down at notes.", "Three-Zone Calibration:")
bullet(doc, " MediaPipe HolisticLandmarker captures baseline face pitch/yaw and shoulder width into React useRef memory, eliminating false 'looking away' alerts across different laptop hinge angles or phone stands.", "Hardware-Agnostic Thresholds:")

h2(doc, "Step 3 — 60-Second Live Practice Run — Dual Local Pipeline (Screen #2)")
bullet(doc, " @mediapipe/tasks-vision (pin the exact version after verifying availability) runs a unified HolisticLandmarker pass (holistic_landmarker.task, runningMode: \"VIDEO\") inside a throttled requestAnimationFrame loop. It tracks eye-contact stability (478 face landmarks), shoulder sway/fidgeting (33 pose landmarks), and open vs. frozen hand gestures (21 landmarks per hand), logging timestamped events (e.g., 0:14 Looked away 2.4s, 0:49 Open gesture) into a compact JSON array.", "On-Device Vision (5-8 FPS):")
bullet(doc, " Browser MediaRecorder records smooth 30 FPS local video directly into IndexedDB (idb) so video never leaves the user's device and survives unlock modals. Feature-detect the recording MIME type — Safari records audio/mp4 rather than audio/webm;codecs=opus. Simultaneously, a lightweight ~250 KB Opus audio track is captured while the Web Audio API computes local silence/pause durations (e.g., 0:27 3.1s awkward pause).", "Parallel Media Capture (30 FPS Video + ~250 KB Opus):")

h2(doc, "Step 4 — Multimodal Speech & Content Analysis (Backend -> Gemini)")
bullet(doc, " The browser uploads only the ~250 KB audio clip, mode/prompt, and vision telemetry JSON to POST /api/sessions/analyze. Express invokes the pinned Gemini Flash model via @google/genai with a strict JSON Structured Output schema. Keep a budget fallback model configured.", "Single Structured AI Call:")
bullet(doc, " Returns Readiness Score (0-100), headline stat, verbatim transcript, exact English & Banglish filler timestamps ('umm', 'uhh', 'actually', 'mane'), WPM, STAR-structure score, exact 'Say This Instead' text rewrite, 2 targeted Viva/Interviewer Follow-Up Questions probing weak spots in the answer, and (in IELTS Mode) a 4-pillar Estimated IELTS Band Score (Fluency & Coherence, Lexical Resource, Grammar, Delivery).", "Rich Diagnostic Payload:")
bullet(doc, " The backend merges MediaPipe gaze/gesture pins with Gemini filler/pause pins into one unified timeline, stores the full JSON in SQLite (unlocked = 0), and returns only the free preview to the frontend. The uploaded audio is deleted immediately after the model responds.", "Timeline Fusion & Paywall Gate:")

h2(doc, "Step 5 — Free Preview -> In-Page Carrier Unlock (Screen #3: Report & Replay)")
bullet(doc, " Screen #3 immediately renders the Overall Readiness Score (e.g., 68/100 or Band 6.5 in IELTS Mode) and top headline stat for free.", "Zero-Friction Free Preview:")
bullet(doc, " Clicking Unlock opens an in-page modal — never reloading the browser — keeping the IndexedDB video ready. Users choose Option A: Pay-Per-Mock via CaaS (BDT 5-10, 2-step OTP from mobile balance) OR Option B: Weekly Prep Pass via Subscription (BDT 15/week unlimited mocks + trend tracking with clear BDT disclosure and 1-step STOP opt-out). The amount is chosen server-side from a price table; it never comes from client input.", "In-Page Payment Modal (Zero Reload):")

h2(doc, "Step 6 — Interactive Timestamped Replay & 30-Second Follow-Up Drill (Screen #3)")
bullet(doc, " Once unlocked, Screen #3 loads the full JSON report and attaches the local IndexedDB video Blob. Clicking any red/green pin (0:14 Looked away, 0:27 3.1s pause, 0:38 'umm/mane' cluster, 0:49 Confident gesture) sets videoRef.current.currentTime = pin.sec for instant playback alongside the 'Say This Instead' rewrite and 4-pillar IELTS Band bars.", "Pin-to-Second Video Scrubbing:")
bullet(doc, " Users click 'Practice Follow-Up (30s)' on either of the 2 AI-generated viva/interviewer follow-up questions to loop directly back to Step 3 with a 30-second countdown.", "Realistic Examiner Follow-Up Grilling:")

h2(doc, "Step 7 — Outside-the-Room Offline Support: SMS, MO Commands & USSD (Screens #3 & #4)")
bullet(doc, " Users send their top 2 personal fixes via POST /sms/send (live 'Delivered' badge via /sms/report). On Screen #4, they can set their real viva/interview timestamp; a node-cron worker texts their 1-SMS Pocket Cheat-Sheet 1 hour beforehand — readable completely offline outside the interview room.", "Post-Mock & 1-Hour Pre-Interview Cheat-Sheet SMS (MT + DLR):")
bullet(doc, " Texting 'PM TIPS' pulls the user's top 3 fixes anytime; busy mentors or seniors text 'PM FEEDBACK <code> <tip>' to inject feedback directly into the student's dashboard (mentor_feedback table) in 10 seconds without opening a web app. The share code is unguessable and sender rate limits apply; tips are marked unverified.", "Two-Way MO SMS Webhooks:")
bullet(doc, " Dialing *code# opens a SQLite-backed ASCII menu to inspect last session's Top 3 fixes, draw a quick mental-rehearsal prompt, or Subscribe/Unsubscribe.", "Zero-Data USSD Companion (*code#):")

h2(doc, "Step 8 — Recruiter/Club Cohorts & Built-In Judge Simulator (Screens #5 & #6)")
bullet(doc, " University career clubs, IELTS coaching centers, and HR recruiters generate a 1-question challenge link, send Cohort Invite SMS blasts only to consented numbers (capped per cohort), and review a SIM-verified candidate readiness leaderboard.", "Cohort / Recruiter Screen (#5):")
bullet(doc, " Lets AppQuest 2.0 judges test OTP, 2-step CaaS debits, Subscription opt-in/STOP, MO SMS ('PM TIPS' & 'PM FEEDBACK'), USSD *code# navigation, and live masked webhook logs directly on the deployed URL — even without holding a whitelisted Banglalink SIM. Simulated settlements are isolated in the ledger (transactions.simulated = 1) and never touch real charges.", "Built-In Phone Simulator & Webhook Log (#6):")

h2(doc, "Screen-by-Screen Responsibility Matrix (6 Lean Screens)")
add_table(doc,
          ["Screen", "Build Tier", "Core Functionality"],
          [
              [("Screen #1: Landing & Mode Picker", True), "Tier 1",
               "Mode selector (Viva / Job / IELTS / Pitch / Custom JD) + one-time Banglalink OTP SIM binding."],
              [("Screen #2: Live Practice Arena", True), "Tier 1",
               "3-sec gaze calibration, HolisticLandmarker (5-8 FPS), 30 FPS local video -> IndexedDB, ~250 KB Opus capture."],
              [("Screen #3: Report & Replay Screen", True), "Tier 1",
               "Free preview -> in-page CaaS/Sub unlock -> clickable timestamped replay, IELTS Band, rewrite, 2 Follow-Ups, Pocket SMS."],
              [("Screen #4: Progress Dashboard", True), "Tier 2",
               "Chart.js multi-session score trendline, real interview countdown (1h SMS cron), mentor SMS tips, 1-step STOP opt-out."],
              [("Screen #5: Cohort / Recruiter View", True), "Tier 2",
               "1-question challenge generator, consented bulk invite SMS dispatch, and SIM-verified candidate readiness table."],
              [("Screen #6: Phone Simulator & Logs", True), "Tier 1",
               "Interactive virtual Banglalink phone (SMS/OTP/CaaS/USSD) + real-time sanitized webhook inspector for judges."],
          ],
          widths=[5.6, 1.8, 9.8])

# ---------------- 03 ----------------
h1(doc, "03  Complete Technology Stack (Unified TypeScript)")
para(doc, "Standardizing on TypeScript across both client/ and server/ eliminates context-switching during the 4-day (1-2-1) build and matches hSenid's official Applink-as-a-Skill Node/TypeScript tooling.")

add_table(doc,
          ["Layer", "Technology", "Exact Role & Engineering Rationale"],
          [
              [("Frontend Core", True), "React 19 + Vite + TypeScript",
               "Instant HMR for tuning gaze/gesture thresholds; pure SPA with zero SSR hydration conflicts against webcam, MediaRecorder, and IndexedDB APIs."],
              [("UI & Charts", True), "Tailwind CSS v4 + Lucide React + Chart.js (react-chartjs-2)",
               "Rapid styling across all 6 screens, clickable timeline scrub pins, 4-pillar IELTS Band bars, and multi-session trendlines on Screen #4."],
              [("Client State", True), "Zustand + React useRef",
               "Keeps 5-8 FPS MediaPipe landmark math and requestAnimationFrame loops inside useRef (zero React lag) while Zustand manages screen state, auth, unlock modals, and report data."],
              [("On-Device Vision", True), "@mediapipe/tasks-vision — HolisticLandmarker",
               "Single holistic_landmarker.task pass tracking 478 face + 33 pose + 2x21 hand landmarks in WASM (runningMode: \"VIDEO\"). Host .task and /wasm inside client/public/ (never use the removed FilesetResolver.isSimdSupported). Pin the exact version after verifying it is published."],
              [("Local Media & Storage", True), "MediaRecorder API + Web Audio API + idb (IndexedDB)",
               "Records 30 FPS local video into IndexedDB (survives payment modals with zero cloud cost), extracts ~250 KB audio, and detects silence pauses locally. Feature-detect the audio MIME type (Safari records audio/mp4)."],
              [("Multimodal Speech AI", True), "Google Gemini API (@google/genai)",
               "Native audio ingestion + strict JSON Structured Outputs. Pin the current stable Flash model at build time; keep a budget Flash-Lite model configured as fallback. The model version is confirmed against the provider's published list before Day 2."],
              [("Backend Server", True), "Node.js 20+ + Express + TypeScript (tsx) + Zod + Multer + node-cron",
               "Secures Gemini & AppLink credentials, parses audio uploads via multer memory storage, validates contracts with Zod, serves all 5 AppLink webhooks, and schedules 1h pre-viva SMS alerts."],
              [("Database & Auth", True), "SQLite (better-sqlite3) + jsonwebtoken + cookie-parser",
               "Zero-config single-file DB (pitchmirror.db) with 8 tables including CaaS idempotency, consent evidence, and sanitized webhook logs; httpOnly JWT cookies keep returning users signed in without repeat OTP. Same-origin deployment keeps the cookie first-party."],
              [("Telco Dev & Validation", True), "hSenidMobileCPaaS/Applink-as-a-Skill",
               "Cloned into .applink/ and linked in AGENTS.md for OpenCode Desktop; provides the offline payload validator (node .applink/tools/applink.mjs) and the local mock server (scripts/mock-applink.mjs, port 8089)."],
              [("Deployment & HTTPS", True), "Single VPS (Caddy + Node + SQLite + cron); Vercel + Render alternative",
               "A VPS gives a static egress IP (required by Applink's allow-list), same-origin cookies, a persistent SQLite disk, and always-on cron. Browser webcams require HTTPS outside localhost; AppLink callbacks require a public HTTPS endpoint."],
          ],
          widths=[3.6, 5.4, 8.2])

# ---------------- 04 ----------------
h1(doc, "04  3-Tier System Architecture & API Contracts")
figure(doc, FIG / "page6_0.png",
       "Figure 2: Three-tier PitchMirror Pro architecture enforcing strict zero-video privacy, secure backend credential isolation, and dual Live/Mock AppLink routing.")

h2(doc, "Core Privacy & Bandwidth Boundary")
bullet(doc, " Storing 30 FPS webcam recordings inside browser IndexedDB eliminates cloud storage bills, cuts per-session upload payload to ~250 KB audio (ideal for Bangladeshi campus/mobile Wi-Fi), and makes the 'Video Never Leaves Your Device' claim verifiable live in browser DevTools. The uploaded audio is deleted immediately after analysis.", "Zero-Video Cloud Footprint:")
bullet(doc, " GEMINI_API_KEY, APPLINK_APP_ID, and APPLINK_PASSWORD exist exclusively inside server/.env and are never shipped to the React client bundle.", "Credential Isolation:")

h2(doc, "Complete REST API & Inbound Webhook Route Map")
add_table(doc,
          ["Endpoint", "Direction", "Responsibility"],
          [
              [("POST /api/auth/otp/request\nPOST /api/auth/otp/verify", True), "Client -> Server",
               "Triggers Banglalink OTP SIM binding, verifies the 5-min code (max 5 attempts), creates/updates the SQLite user, and sets an httpOnly JWT cookie."],
              [("POST /api/sessions/analyze", True), "Client -> Server",
               "Accepts multipart ~250 KB audio + vision telemetry JSON; calls Gemini; saves the full report (unlocked=0); deletes the audio; returns the free preview."],
              [("GET /api/reports/:id", True), "Client -> Server",
               "Returns the free preview if locked, or the full report + merged timeline pins + mentor SMS tips once unlocked via CaaS or active Subscription."],
              [("POST /api/billing/caas/initiate\nPOST /api/billing/caas/verify", True), "Client -> Server",
               "Runs the 2-step CaaS BDT 5-10 report unlock with SQLite externalTrxId idempotency and requestCorrelator reuse. Settlement happens only on the charging notification."],
              [("POST /api/billing/sub/start\nPOST /api/billing/sub/stop", True), "Client -> Server",
               "Starts/Stops the BDT 15/week Prep Pass. Returning state is answered from the local subscription mirror; STOP calls /subscription/send action:'0'."],
              [("POST /api/sms/cheat-sheet\nPOST /api/sessions/:id/schedule", True), "Client -> Server",
               "Dispatches an instant Pocket Cheat-Sheet SMS or schedules a 1-hour pre-interview cron SMS reminder."],
              [("POST /api/cohorts\nPOST /api/cohorts/:code/invite", True), "Client -> Server",
               "Creates a 1-question recruiter/club cohort challenge and dispatches cohort invite SMS alerts to consented numbers only."],
              [("POST /api/simulator/*", True), "Client -> Server",
               "Drives Screen #6's virtual Banglalink phone (simulates OTP, CaaS settlement, MO SMS, and USSD without a live SIM) against the sandbox ledger only."],
              [("POST /api/applink/subscription/notify", True), "AppLink -> Server",
               "Receives REGISTERED/UNREGISTERED lifecycle pushes. The payload contains your API password — strip it before any log. NEVER log the raw body."],
              [("POST /api/applink/sms/receive\nPOST /api/applink/sms/report", True), "AppLink -> Server",
               "Parses 'PM TIPS' and 'PM FEEDBACK <code> <tip>' inbound SMS; updates live SMS Delivery Receipt (DLR) badges."],
              [("POST /api/applink/caas/charging-notification\nPOST /api/applink/ussd/receive", True), "AppLink -> Server",
               "Finalizes CaaS transaction settlement (compares paidAmount/balanceDue, then flips report unlocked=1) and serves SQLite-backed USSD *code# ASCII menus."],
          ],
          widths=[6.8, 3.0, 7.4])

h2(doc, "Gemini Strict JSON Structured Output Contract")
para(doc, "Single Gemini response schema (ieltsBand included when mode === 'IELTS'; merged with MediaPipe pins in the backend).", size=9, color=GRAY)
add_code(doc, """{
  "readinessScore": 68,
  "headlineStat": "178 WPM (rushing) with 6 English/Banglish filler words",
  "transcript": "Actually, mane, our thesis addresses clinic triage delays...",
  "wpm": 178,
  "starScore": { "situation": 7, "task": 6, "action": 8, "result": 5 },
  "ieltsBand": {
    "overall": 6.5,
    "fluencyCoherence": 6.0, "lexicalResource": 6.5,
    "grammarAccuracy": 6.5, "deliveryPronunciation": 7.0
  },
  "timelinePins": [
    { "sec": 14, "type": "gaze", "label": "Looked away from lens (2.4s)" },
    { "sec": 27, "type": "pause", "label": "3.1s awkward silence" },
    { "sec": 38, "type": "filler", "label": "Filler cluster: 'actually, mane'" },
    { "sec": 49, "type": "gesture", "label": "Confident open-palm gesture" }
  ],
  "sayThisInstead": "Our thesis solves rural clinic triage delays by deploying...",
  "topFixes": [
    "Slow pace from 178 WPM down to 135 WPM",
    "Replace 'actually/mane' fillers with a 1-second silent breath"
  ],
  "followUpQuestions": [
    "How does your pipeline perform when clinic audio has heavy background noise?",
    "What was the biggest technical limitation you observed during validation?"
  ]
}""")

# ---------------- 05 ----------------
h1(doc, "05  Banglalink AppLink Integration & Wire-Contract Guardrails")
para(doc, "Every outbound call to https://api.applink.com.bd flows through a single typed wrapper (server/src/applink/client.ts) built strictly against the hSenidMobileCPaaS/Applink-as-a-Skill contract. Configure one environment variable per provisioned service; an unset endpoint makes the client refuse the call locally instead of failing with E1309 at the platform.")

figure(doc, FIG / "page8_0.png",
       "Figure 3: Two-step AppLink CaaS payment flow enforcing SQLite externalTrxId idempotency and same-correlator OTP retries.")

add_table(doc,
          ["AppLink API", "Exact Endpoints & Webhooks", "Role in PitchMirror Pro"],
          [
              [("CaaS (Direct Carrier Billing)", True),
               "POST /caas/direct/debit\nPOST /caas/otp/verify\nWebhook: /api/applink/caas/charging-notification",
               "BDT 5-10 pay-per-mock unlock for a single full report, timestamped replay, rewrite, and follow-up drill. Settlement only from the charging notification."],
              [("Subscription API", True),
               "POST /subscription/send (action '1' / '0')\nPOST /subscription/getSubscriberChargingInfo\nWebhook: /api/applink/subscription/notify",
               "BDT 15/week 'Placement / IELTS Pass' (unlimited mocks + trendline) with clear BDT disclosure and 1-step STOP opt-out. Charging-info is used only for scheduled reconciliation (max 10 MSISDNs per call)."],
              [("SMS API (MT, MO & DLR)", True),
               "POST /sms/send (encoding '0', deliveryStatusRequest '1')\nWebhooks: /api/applink/sms/receive (MO), /api/applink/sms/report (DLR)",
               "Post-mock & 1h pre-viva Pocket Cheat-Sheet SMS; MO 'PM TIPS' & 'PM FEEDBACK <code> <tip>'; Cohort Invite SMS to consented numbers."],
              [("OTP API", True),
               "POST /otp/request\nPOST /otp/verify",
               "One-time Banglalink SIM binding for Verified Scorecards & Cohort entries; JWT cookie handles returning sessions."],
              [("USSD API (Bonus Channel)", True),
               "POST /ussd/send\nWebhook: /api/applink/ussd/receive",
               "Dial *code# outside the viva hall for zero-data Top 3 fixes, quick prompt, or Subscribe/Unsubscribe (SQLite stateful sessions, TTL 120s)."],
          ],
          widths=[4.4, 6.4, 6.4])

h2(doc, "Status Codes You Must Branch On")
add_table(doc,
          ["Code", "Meaning", "Correct Action"],
          [
              [("S1000", True), "Success", "Proceed."],
              [("P1003", True), "CaaS OTP dispatched — NOT a completed charge", "Persist requestCorrelator; collect the OTP; verify; settle on the notification."],
              [("E1303", True), "Source IP not provisioned", "Run curl -4 https://api.ipify.org on the server; add that IP to Allowed Host Addresses."],
              [("E1313", True), "Authentication failed", "Wrong applicationId/password or inactive application. Not an IP problem."],
              [("E1309", True), "Service not provisioned", "Portal fix; code changes will not help."],
              [("E1326", True), "Insufficient balance", "Tell the user; retry later, not immediately."],
              [("E1337", True), "Duplicate request", "Platform already has the transaction; settle from the notification; never re-roll externalTrxId."],
              [("E1343", True), "MSISDN not whitelisted (Limited Production)", "Add the test number in the portal."],
              [("E1850 / E1851 / E1855", True), "Invalid OTP / expired / bad reference", "Re-prompt against the same correlator; abandon expired; verify uses requestCorrelator as referenceNo."],
              [("E1601 / E1602 / E1603", True), "Transient platform errors", "Backoff with jitter, capped attempts, dead-letter. Never on the debit path."],
          ],
          widths=[4.0, 6.4, 6.8])

h2(doc, "Mandatory AppLink Wire-Contract Guardrails (Enforced in server/src/applink/client.ts)")
bullet(doc, " AppLink returns HTTP 200 even on errors. Always inspect JSON statusCode ('S1000' = success, 'P1003' = CaaS OTP pending, 'E1303' = IP not provisioned, 'E1313' = bad credentials, 'E1337' = duplicate transaction, 'E1850/E1851' = invalid/expired OTP).", "1. Never trust response.ok:")
bullet(doc, " Always pass [\"tel:88019XXXXXXXX\"], never a raw string — the #1 AppLink integration bug.", "2. SMS destinationAddresses must be a JSON array:")
bullet(doc, " Insert externalTrxId into SQLite BEFORE calling /caas/direct/debit. If OTP verification fails, re-prompt against the SAME requestCorrelator — never re-call /caas/direct/debit. A timeout is not a failure: mark UNKNOWN and reconcile.", "3. Zero double-charging on CaaS retries:")
bullet(doc, " Use capital 'C' in Currency: \"BDT\", send amount as a string (\"5.00\"), and coerce subscription baseSize from string to integer before arithmetic/charting.", "4. Exact field casing & types:")
bullet(doc, " AppLink's /subscription/notify callback echoes your API password in the body. Strip password before writing to stdout or the SQLite webhook_logs table.", "5. Strip secrets before logging webhooks:")
bullet(doc, " Store the active *code# session step and MSISDN in SQLite so restarts or container scaling never drop a live USSD menu. TTL 120 seconds; echo the platform sessionId; end with mt-fin.", "6. Persist USSD sessions in SQLite (never an in-memory map):")
bullet(doc, " Flip unlocked=1 only from /caas/charging-notification, after comparing paidAmount to amount_bdt and confirming balanceDue = 0. A non-zero balanceDue is a partial payment and must not unlock. Dedupe on externalTrxId + statusCode.", "7. Settle only on the charging notification:")
bullet(doc, " Every webhook route returns HTTP 200 with {\"statusCode\":\"S1000\",\"statusDetail\":\"Success\"} immediately, validates the schema, dedupes on the documented key, and processes out of band. Even malformed or wrong-application payloads get 200 — a 4xx/5xx just triggers redelivery.", "8. Acknowledge every webhook first:")

h2(doc, "CaaS Unlock State Machine (Corrected)")
add_code(doc, """POST /api/billing/caas/initiate { reportId }
  1. require JWT
  2. amount = PRICE_TABLE[mode] (server-side only, never client input)
  3. externalTrxId = crypto.randomUUID()
  4. INSERT transactions(external_trx_id, report_id, amount_bdt,
                         status='PENDING', simulated = (mode === 'simulator'))
  5. startCharge({ externalTrxId, amount: "5.00",
                   paymentInstrumentName: 'Mobile Account',
                   subscriberId, Currency: 'BDT' })
     P1003  -> status='OTP_SENT', store requestCorrelator + internalTrxId
     E13xx  -> status='FAILED'
     timeout-> status='UNKNOWN' (reconcile; never re-send)
  6. Never start a second charge for this report while PENDING/OTP_SENT/UNKNOWN exists.

POST /api/billing/caas/verify { txId, otp }
  1. load tx by external_trx_id (must be OTP_SENT, same user, not SETTLED)
  2. confirmCharge({ referenceNo: tx.correlator, otp,
                     sourceAddress: user.msisdn })
     S1000  -> status='VERIFIED'   (DO NOT unlock yet)
     E1850  -> re-prompt, SAME correlator (max 5 attempts)
     E1851  -> status='FAILED'; user may start a genuinely new charge
     E1326  -> insufficient balance; status='FAILED'
     E1337  -> duplicate; resolve from the notification
     E1855  -> bug: wrong identifier; alert ops

SETTLEMENT (only from the charging notification)
  match on externalTrxId; dedupe on externalTrxId + statusCode
  paidAmount == amount_bdt && balanceDue == 0 -> SETTLED, unlocked=1
  paidAmount > 0 && balanceDue > 0             -> PARTIAL, no unlock
  otherwise                                    -> FAILED

RECONCILIATION (scheduled, never re-debits)
  every 5 min: PENDING/OTP_SENT/UNKNOWN older than 5 min -> resolve from
               notification; after 30 min mark UNKNOWN and alert ops
  nightly:     stale subscription mirrors, batches of <=10 MSISDNs,
               POST /subscription/getSubscriberChargingInfo""")

# ---------------- 06 ----------------
h1(doc, "06  8-Table SQLite Schema & Monorepo Folder Layout")
add_table(doc,
          ["Table Name", "Key Columns", "Purpose"],
          [
              [("users", True),
               "id, msisdn (UNIQUE), otp_verified, sub_status, sub_expires_at, sub_confirmed_at, created_at",
               "Banglalink SIM binding, local mirror of Prep Pass status (REGISTERED / UNREGISTERED), JWT identity, and when the mirror was last confirmed."],
              [("sessions", True),
               "id, user_id, mode, prompt_text, duration_sec, vision_summary_json, scheduled_interview_at, sms_reminder_sent",
               "Practice session metadata, vision telemetry summary, and 1h pre-interview cron SMS reminder flag."],
              [("reports", True),
               "id, session_id, unlocked, readiness_score, ielts_band_json, report_json, share_code (UNIQUE)",
               "Gemini JSON output, free vs. unlocked paywall flag, and an unguessable nanoid(12) share code for mentors."],
              [("transactions", True),
               "external_trx_id (PK), user_id, report_id, amount_bdt (poisha), correlator, internal_trx_id, status, simulated, paid_amount, balance_due, updated_at",
               "Strict CaaS idempotency ledger (PENDING -> OTP_SENT -> VERIFIED -> SETTLED / PARTIAL / FAILED / UNKNOWN) preventing duplicate real-money charges."],
              [("cohorts", True),
               "id, creator_name, org_name, question_text, invite_code (UNIQUE), created_at",
               "Powers Screen #5 (Career Center, IELTS Institute, and HR 1-question spoken challenges)."],
              [("mentor_feedback", True),
               "id, report_id, sender_msisdn, tip_text, received_at",
               "Stores tips texted via MO SMS 'PM FEEDBACK <code> <tip>' and renders them live on the student's report (marked unverified)."],
              [("webhook_logs", True),
               "id, channel, direction, masked_payload_json, status_code, created_at",
               "Powers Screen #6's real-time Judge Webhook Inspector (passwords/OTP/correlators masked before insert)."],
              [("consent_log", True),
               "id, user_id, kind, wording, amount_bdt, channel, created_at",
               "Compliance evidence: what the user agreed to, when, on which channel, and the exact amount disclosed."],
          ],
          widths=[3.2, 7.4, 6.6])

h2(doc, "Isolated Monorepo Folder Structure (Zero Git Merge Collisions)")
add_code(doc, """pitchmirror-pro/
├── .applink/                     # Cloned hSenidMobileCPaaS/Applink-as-a-Skill (gitignored)
├── AGENTS.md                     # References .applink/AGENTS.md for OpenCode Desktop
├── docs/                         # Corrected architecture (this document)
├── client/                       # React 19 + Vite + TypeScript (Dev 1 & Dev 2)
│   ├── public/
│   │   ├── models/holistic_landmarker.task
│   │   └── wasm/                 # Copied from node_modules/@mediapipe/tasks-vision/wasm
│   └── src/
│       ├── vision/               # Dev 1: HolisticLandmarker, 3s calibration,
│       │                         #   MediaRecorder (MIME feature-detect), IndexedDB
│       ├── screens/              # Dev 2: 6 focused screens + in-page unlock modal
│       └── store/                # Zustand state store
└── server/                       # Express + TypeScript + SQLite (Dev 3)
    ├── .env                      # credentials; never committed
    ├── .env.example              # placeholders only
    └── src/
        ├── config.ts             # fail-loud startup, per-service endpoint map
        ├── ai/                   # Gemini client + Zod output validation
        ├── applink/              # typed client.ts, types.ts, simulator.ts
        ├── routes/               # /api/auth, /api/sessions, /api/billing,
        │                         #   /api/cohorts, /api/reports, /api/simulator
        ├── webhooks/             # /api/applink/{sms-mo,sms-dlr,ussd,
        │                         #   subscription,caas}
        ├── jobs/                 # reconcile.ts, reminders.ts, subscription-sync.ts
        ├── middleware/           # auth.ts, rateLimit.ts, verifySourceIp.ts
        └── db/                   # better-sqlite3 schema.sql & typed query helpers""")

h2(doc, "Template for server/.env (One Variable per Provisioned Service)")
add_code(doc, """PORT=4000
NODE_ENV=production
JWT_SECRET=replace_with_64_char_random_secret
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=pin_current_stable_flash
GEMINI_FALLBACK_MODEL=pin_budget_flash_lite

# live | mock | simulator — selects which URL set is used (never a base URL)
APPLINK_MODE=live
APPLINK_APP_ID=APP_XXXXXX
APPLINK_PASSWORD=replace-me

APPLINK_OTP_REQUEST_URL=https://api.applink.com.bd/otp/request
APPLINK_OTP_VERIFY_URL=https://api.applink.com.bd/otp/verify
APPLINK_SMS_SEND_URL=https://api.applink.com.bd/sms/send
APPLINK_SUBSCRIPTION_SEND_URL=https://api.applink.com.bd/subscription/send
APPLINK_SUBSCRIPTION_QUERY_BASE_URL=https://api.applink.com.bd/subscription/query-base
APPLINK_SUBSCRIPTION_CHARGING_INFO_URL=https://api.applink.com.bd/subscription/getSubscriberChargingInfo
APPLINK_CAAS_DEBIT_URL=https://api.applink.com.bd/caas/direct/debit
APPLINK_CAAS_OTP_VERIFY_URL=https://api.applink.com.bd/caas/otp/verify
APPLINK_USSD_SEND_URL=https://api.applink.com.bd/ussd/send
# APPLINK_CAAS_BALANCE_URL=https://api.applink.com.bd/caas/get/balance
#   Confirm with support before enabling the balance query.

# Local mock (APPLINK_MODE=mock): point each configured service at
#   http://127.0.0.1:8089/<service-path>
SIMULATOR_ENABLED=true""")

# ---------------- 07 ----------------
h1(doc, "07  Tiered 1-2-1 Execution Plan & Day 1 PowerShell Kickoff")
h2(doc, "Protect Your 4-Day Timeline: Build Tier 1 Golden Path Before Tier 2 Expansion")
bullet(doc, " Screen #1 (Landing/Mode/OTP) + Screen #2 (Calibration + HolisticLandmarker + IndexedDB Video + audio) + Screen #3 (Gemini Report + Free Preview + In-Page CaaS/Sub Unlock + Interactive Pin Replay + IELTS Band + 2 Follow-Ups + Pocket Cheat-Sheet SMS) + Screen #6 (Built-In Judge Phone Simulator & Masked Webhook Log).", "Tier 1 — Golden Path (Lock End-to-End First):")
bullet(doc, " Screen #4 (Progress Dashboard + 1h Pre-Interview Cron SMS + 1-Step STOP Opt-Out) + Screen #5 (Cohort / Recruiter Challenge & Consented Invite SMS) + MO SMS ('PM TIPS', 'PM FEEDBACK') + USSD (*code#) companion menu.", "Tier 2 — High-Value Expansion (Build Once Tier 1 Is Green):")
bullet(doc, " Cloud video storage/streaming, custom ML model training, and complex multi-tier enterprise billing.", "Explicitly Out of MVP:")

add_table(doc,
          ["Day & Phase", "Team Milestones & Concrete Deliverables"],
          [
              [("Day 1\nPlanning & Setup", True),
               "Register on dev.applink.com.bd and request provisioning for CaaS, Subscription, SMS, OTP, and USSD immediately. "
               "Provision the VPS + domain + TLS; confirm the static egress IP with curl -4 https://api.ipify.org and register it in Allowed Host Addresses. "
               "Scaffold the pitchmirror-pro/ monorepo, clone Applink-as-a-Skill into .applink/, and reference .applink/AGENTS.md in root AGENTS.md. "
               "Download holistic_landmarker.task & WASM binaries into client/public/. Verify the pinned Gemini model's JSON Structured Output with a test audio clip."],
              [("Day 2\nHeavy Build — Tier 1\n(Core Demo Lock)", True),
               "Dev 1 (CV & Media): 3-sec smart calibration, HolisticLandmarker 5-8 FPS loop, 30 FPS MediaRecorder -> IndexedDB, ~250 KB audio + silence detection, Safari MIME detection. "
               "Dev 2 (Frontend UI): Screens #1, #2, #3 (in-page unlock modal, clickable timeline pins, IELTS 4-pillar card, 2 Follow-Up 30s drill triggers) & Screen #6 UI. "
               "Dev 3 (Backend & AppLink): 8-table SQLite DB, Gemini analyzer + Zod, OTP + JWT (same-origin), 2-step CaaS + notification settlement + reconciliation job, Subscription mirror, Pocket Cheat-Sheet SMS, and simulator sandbox."],
              [("Day 3\nHeavy Build — Tier 2\n(Retention & Cohorts)", True),
               "Build Screen #4 (Chart.js progress trendline, real interview countdown + 1h SMS reminder, mentor tips panel, STOP button). "
               "Build Screen #5 (Recruiter/Club 1-question cohort builder, consented invite SMS, SIM-verified readiness leaderboard). "
               "Wire MO SMS parser ('PM TIPS' & 'PM FEEDBACK <code> <tip>') and the SQLite-backed USSD *code# menu."],
              [("Day 4\nLive SIM Verification\n& Submission", True),
               "Test live on a physical Banglalink SIM (OTP, CaaS BDT 5 debit, Sub BDT 15/wk, DLR-verified SMS, MO SMS). "
               "Verify IndexedDB local video survives the CaaS unlock cleanly on Chrome, Edge, and mobile browsers (including iPhone Safari). "
               "Deploy and verify Screen #6 Phone Simulator works on the live public URL without a SIM. "
               "Record a backup demo video and finalize the AppQuest 2.0 pitch deck."],
          ],
          widths=[4.4, 12.8])

h2(doc, "Pre-Demo Green Gates")
for g in [
    "query-base returns S1000 from the production host (proves credentials + egress IP).",
    "JWT cookie survives reload on the production domain on desktop and iPhone.",
    "Mock run shows zero BAD lines; /fail/ and /variant/ responses are handled.",
    "Duplicate charging notification: one SETTLED row, no double unlock.",
    "Partial payment (balanceDue != 0): report stays locked.",
    "Simulator unlock leaves no simulated=0 transaction row.",
    "Reconciliation job leaves no transaction stuck longer than 30 minutes.",
    "STOP opt-out stops queued SMS as well as future ones.",
    "No password, OTP, referenceNo, or requestCorrelator in any log line.",
]:
    bullet(doc, g)

h2(doc, "Windows PowerShell Day 1 Kickoff Script (OpenCode + AppLink Setup)")
add_code(doc, """# Run inside your pitchmirror-pro/ workspace root in Windows PowerShell

# 1. Clone the official AppLink AI skill (keep .applink/ in .gitignore)
git clone https://github.com/hSenidMobileCPaaS/Applink-as-a-Skill .applink

# 2. Link AppLink rules into root AGENTS.md for OpenCode Desktop
Add-Content -Path "AGENTS.md" -Value "`nRead and strictly follow .applink/AGENTS.md for all Banglalink AppLink endpoints, statusCode checks, CaaS idempotency, and webhook security."

# 3. Confirm the production egress IP (run on the server that will call AppLink)
curl.exe -4 https://api.ipify.org

# 4. Validate CaaS and SMS request payloads offline (zero network calls)
node .applink/tools/applink.mjs validate caas-otp-generation '{\"applicationId\":\"APP_1\",\"password\":\"replace-me\",\"externalTrxId\":\"trx_001\",\"amount\":\"5.00\",\"paymentInstrumentName\":\"Mobile Account\",\"subscriberId\":\"tel:8801959979376\",\"Currency\":\"BDT\"}'

node .applink/tools/applink.mjs validate sms-send '{\"version\":\"1.0\",\"applicationId\":\"APP_1\",\"password\":\"replace-me\",\"message\":\"Top Fix: Slow pace to 135 WPM\",\"destinationAddresses\":[\"tel:8801959979376\"]}'

# 5. Start the local AppLink mock server (Terminal 1, port 8089)
node .applink/scripts/mock-applink.mjs

# 6. Expose the local Express backend on HTTPS for webhook registration (Terminal 2)
cloudflared tunnel --url http://localhost:4000""")

# Closing note
closing = doc.add_paragraph()
closing.paragraph_format.space_before = Pt(16)
cr = closing.add_run("Contract reference: .applink/references/13-curl-reference.md (every endpoint as a runnable curl), .applink/references/08-status-codes.md (30 published codes), "
                     ".applink/references/05-caas.md (two-step charging), .applink/references/07-callbacks.md (all five webhooks).")
cr.font.size = Pt(8)
cr.italic = True
cr.font.color.rgb = GRAY

doc.save(OUT)
print("saved", OUT, OUT.stat().st_size, "bytes")
