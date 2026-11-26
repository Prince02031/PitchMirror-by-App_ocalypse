import type {
  Candidate,
  Cohort,
  Mode,
  ReportAnalysis,
  SessionReport,
  SmsEvent,
  WebhookEvent,
} from "./types";

function analysis(
  mode: Mode,
  score: number,
  wpm: number,
  opts: { ielts?: number; headline: string; say: string; fixes: string[]; followUps: string[] },
): ReportAnalysis {
  const band = opts.ielts;
  return {
    readinessScore: score,
    headlineStat: opts.headline,
    transcript:
      mode === "ielts"
        ? "Well, the piece of technology I find most difficult to use is probably the university learning portal. It looks simple, but every semester the navigation changes, and I lose time finding the assignment submission page."
        : mode === "thesis"
          ? "Actually, mane, our thesis addresses clinic triage delays using a lightweight triage model. We trained on low-resource Bangla data, and the evaluation shows a clear improvement over the baseline, although our validation set was limited."
          : "So, in my last role I led a small team that rebuilt the onboarding flow. The situation was that activation had dropped, my task was to reduce drop-off, I ran a funnel analysis and shipped a guided setup, and the result was a fourteen percent lift in week-one retention.",
    wpm,
    starScore: {
      situation: Math.min(9, Math.round(score / 11)),
      task: Math.min(9, Math.round(score / 12)),
      action: Math.min(9, Math.round(score / 10)),
      result: Math.min(9, Math.round(score / 13)),
    },
    ieltsBand:
      band !== undefined
        ? {
            overall: band,
            fluencyCoherence: Math.max(4, band - 0.5),
            lexicalResource: band,
            grammarAccuracy: Math.min(9, band + 0.5),
            deliveryPronunciation: Math.min(9, band + 0.5),
          }
        : undefined,
    timelinePins: [
      { sec: 14, type: "gaze", label: "Looked away from lens (2.4s)" },
      { sec: 27, type: "pause", label: "3.1s hesitation pause" },
      { sec: 38, type: "filler", label: "Filler cluster: 'actually, mane'" },
      { sec: 49, type: "gesture", label: "Confident open-palm gesture", good: true },
      { sec: 92, type: "gesture", label: "Clear closing statement", good: true },
    ],
    sayThisInstead: opts.say,
    topFixes: opts.fixes,
    followUpQuestions: opts.followUps,
    engine: "on-device",
  };
}

function report(
  id: string,
  mode: Mode,
  prompt: string,
  daysAgo: number,
  unlocked: boolean,
  a: ReportAnalysis,
  metrics: { eye: number; posture: number; wpm: number; fillers: number; duration: number },
): SessionReport {
  return {
    id,
    mode,
    prompt,
    createdAt: Date.now() - daysAgo * 24 * 60 * 60 * 1000,
    unlocked,
    metrics: {
      eyeContact: metrics.eye,
      posture: metrics.posture,
      gestures: 4,
      fidget: 12,
      wpm: metrics.wpm,
      fillers: metrics.fillers,
      durationSec: metrics.duration,
      speechRatio: 0.72,
      pauses: [{ sec: 27, len: 3.1 }],
    },
    analysis: a,
  };
}

export const seedReports: SessionReport[] = [
  report(
    "r-demo-1",
    "thesis",
    "CSE499 thesis defense: low-resource Bangla sentiment analysis with transformer attention.",
    7,
    true,
    analysis("thesis", 61, 171, {
      headline: "171 WPM with 7 English/Banglish filler words",
      say: "To mitigate low-resource Bengali data sparsity, we leveraged cross-lingual transfer learning, yielding an 11.4% F1 improvement over the BiLSTM baseline.",
      fixes: [
        "Slow pace from 171 WPM to a 140–160 WPM band",
        "Replace 'actually/mane' fillers with a one-second silent breath",
      ],
      followUps: [
        "How did you handle class imbalance in the neutral sentiment category?",
        "What was the biggest technical limitation you observed during validation?",
      ],
    }),
    { eye: 74, posture: 88, wpm: 171, fillers: 7, duration: 165 },
  ),
  report(
    "r-demo-2",
    "job",
    "bKash Management Trainee Officer 2025: behavioral interview, STAR stories.",
    4,
    false,
    analysis("job", 68, 178, {
      headline: "178 WPM (rushing) with 6 English/Banglish filler words",
      say: "The activation problem was structural, not motivational. I rebuilt onboarding into three guided steps, instrumented each drop-off point, and delivered a 14% lift in week-one retention.",
      fixes: [
        "Hold eye contact through the result clause instead of looking down",
        "Cut the two long hesitations before the numbers",
      ],
      followUps: [
        "What would you do differently if the lift had not appeared in week one?",
        "How did you get the engineering team to prioritise this?",
      ],
    }),
    { eye: 82, posture: 90, wpm: 178, fillers: 6, duration: 154 },
  ),
  report(
    "r-demo-3",
    "ielts",
    "IELTS Speaking Part 2: describe a piece of technology you find difficult to use.",
    1,
    true,
    analysis("ielts", 74, 152, {
      ielts: 6.5,
      headline: "152 WPM, 2 fillers, strong lexical range on technology",
      say: "The learning portal is deceptively complex: its interface is minimal, yet its information architecture changes every semester, which makes routine tasks unnecessarily time-consuming.",
      fixes: [
        "Extend the monologue to the full two minutes with one concrete example",
        "Soften rising intonation at the end of statements",
      ],
      followUps: [
        "Why do you think institutions keep changing these interfaces?",
        "How could the design be improved for first-year students?",
      ],
    }),
    { eye: 88, posture: 92, wpm: 152, fillers: 2, duration: 141 },
  ),
];

export const seedCohorts: Cohort[] = [
  {
    id: "cohort-demo",
    org: "BRAC University — Dept of CSE",
    track: "thesis",
    prompt:
      "Explain your approach to mitigating class imbalance in Bengali sentiment classification without synthetic oversampling.",
    inviteCode: "brac-cse499-defense-2025",
    invited: 42,
    completed: 31,
    createdAt: Date.now() - 3 * 24 * 60 * 60 * 1000,
  },
];

export const seedCandidates: Candidate[] = [
  { id: "c1", msisdn: "tel:8801911000402", track: "thesis", readiness: 84, wpm: 152, fillers: 1, ielts: 7.5, gaze: 88, carrierVerified: true, cohortId: "cohort-demo" },
  { id: "c2", msisdn: "tel:8801988000120", track: "thesis", readiness: 68, wpm: 178, fillers: 6, ielts: 6.5, gaze: 82, carrierVerified: true, cohortId: "cohort-demo" },
  { id: "c3", msisdn: "tel:8801401000891", track: "job", readiness: 79, wpm: 145, fillers: 2, ielts: 7.0, gaze: 91, carrierVerified: true, cohortId: "cohort-demo" },
  { id: "c4", msisdn: "tel:8801934000552", track: "ielts", readiness: 62, wpm: 132, fillers: 8, ielts: 6.0, gaze: 74, carrierVerified: true, cohortId: "cohort-demo" },
  { id: "c5", msisdn: "tel:8801422000776", track: "pitch", readiness: 88, wpm: 160, fillers: 0, ielts: 8.0, gaze: 95, carrierVerified: true, cohortId: "cohort-demo" },
];

export const seedSms: SmsEvent[] = [
  {
    id: "sms-1",
    direction: "in",
    peer: "21213",
    text: "[PitchMirror] Your verification code is 492018 for the BDT 5.00 practice pass. Valid for 5 minutes. Never share your OTP.",
    at: Date.now() - 45 * 60 * 1000,
    status: "delivered",
  },
  {
    id: "sms-2",
    direction: "in",
    peer: "21213",
    text: "[Banglalink CaaS] Charged BDT 5.00 for PitchMirror evaluation. Balance BDT 142.50. To stop weekly passes dial *121*4*2#.",
    at: Date.now() - 44 * 60 * 1000,
    status: "delivered",
  },
  {
    id: "sms-3",
    direction: "in",
    peer: "21213",
    text: "[PitchMirror SMS] Tip for viva: slow the opening 30 seconds. Replace 'actually mane' with 'specifically'. Good luck!",
    at: Date.now() - 40 * 60 * 1000,
    status: "delivered",
  },
];

export const seedWebhooks: WebhookEvent[] = [
  {
    id: "wh-1",
    path: "/api/applink/caas/charging-notification",
    channel: "caas",
    at: Date.now() - 44 * 60 * 1000,
    status: "200 OK · S1000",
    simulated: false,
    payload: {
      timeStamp: "15-Nov-2023 11:55",
      TotalAmount: "5.00",
      externalTrxId: "trx_demo_001",
      balanceDue: "0",
      statusDetail: "Request was Successfully processed, Due amount fully paid.",
      currency: "BDT",
      version: "1.0",
      internalTrxId: "9111511550014764",
      paidAmount: "5.00",
      referenceId: "8801422222550170004932307900016",
      statusCode: "S1000",
    },
  },
  {
    id: "wh-2",
    path: "/api/applink/sms/report",
    channel: "sms",
    at: Date.now() - 42 * 60 * 1000,
    status: "200 OK · S1000",
    simulated: false,
    payload: {
      destinationAddress: "tel:8801988****120",
      timeStamp: "202311151155",
      requestId: "BL-SMS-771290",
      deliveryStatus: "DELIVERED",
    },
  },
  {
    id: "wh-3",
    path: "/api/applink/subscription/notify",
    channel: "subscription",
    at: Date.now() - 40 * 60 * 1000,
    status: "200 OK · S1000",
    simulated: false,
    payload: {
      timeStamp: "20120113082110",
      version: "1.0",
      applicationId: "APP_XXXXXX",
      password: "***redacted***",
      subscriberId: "tel:8801988****120",
      frequency: "weekly",
      status: "REGISTERED",
    },
  },
];
