import type { Candidate, Cohort, SmsEvent, WebhookEvent } from "./types";

export const seedCohorts: Cohort[] = [
  {
    id: "cohort-demo",
    org: "BRAC University — Dept of CSE",
    track: "job",
    prompt:
      "Describe a project you owned end to end. Cover the situation, your actions, and the measurable result.",
    inviteCode: "brac-cse499-defense-2025",
    invited: 42,
    completed: 31,
    createdAt: Date.now() - 3 * 24 * 60 * 60 * 1000,
  },
];

export const seedCandidates: Candidate[] = [
  { id: "c1", msisdn: "tel:8801911000402", track: "job", readiness: 84, wpm: 152, fillers: 1, ielts: 7.5, gaze: 88, carrierVerified: true, cohortId: "cohort-demo" },
  { id: "c2", msisdn: "tel:8801988000120", track: "job", readiness: 68, wpm: 178, fillers: 6, ielts: 6.5, gaze: 82, carrierVerified: true, cohortId: "cohort-demo" },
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
    text: "[Banglalink CaaS] Charged BDT 5.00 for PitchMirror evaluation. Balance BDT 142.50. Text STOP PM to 21213 to stop weekly passes.",
    at: Date.now() - 44 * 60 * 1000,
    status: "delivered",
  },
  {
    id: "sms-3",
    direction: "in",
    peer: "21213",
    text: "[PitchMirror SMS] Tip for your next run: slow the opening 30 seconds. Replace 'actually mane' with 'specifically'. Good luck!",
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
