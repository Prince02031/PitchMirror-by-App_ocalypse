import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Copy,
  CreditCard,
  Hash,
  Lock,
  MessageSquare,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Terminal,
  Trash2,
} from "lucide-react";
import { Card, Chip, SectionHead, Toast } from "../components/ui";
import { bdt, clamp, generateOtp, maskMsisdn, uid } from "../lib/format";
import { api } from "../lib/api";
import { useStore } from "../lib/store";
import type { WebhookChannel } from "../lib/types";

type Tab = "sms" | "caas" | "ussd";
type Filter = "all" | WebhookChannel;

const USSD_MENU = `PitchMirror Self-Care
1. Check Pass Validity
2. Buy 1x Practice Run (BDT 5)
3. Weekly Unlimited Pack (BDT 15)
4. Stop Auto-Renewal
0. Exit`;

export function SimulatorScreen() {
  const online = useStore((s) => s.online);
  const account = useStore((s) => s.account);
  const sms = useStore((s) => s.sms);
  const webhooks = useStore((s) => s.webhooks);
  const addSms = useStore((s) => s.addSms);
  const addWebhook = useStore((s) => s.addWebhook);
  const clearWebhooks = useStore((s) => s.clearWebhooks);
  const subscription = useStore((s) => s.subscription);
  const activateSubscription = useStore((s) => s.activateSubscription);
  const stopSubscription = useStore((s) => s.stopSubscription);

  const [tab, setTab] = useState<Tab>("sms");
  const [balance, setBalance] = useState(142.5);
  const [filter, setFilter] = useState<Filter>("all");
  const [toast, setToast] = useState<string | null>(null);
  const [ussdSession, setUssdSession] = useState(uid("USSD-"));
  const [ussdScreen, setUssdScreen] = useState<string>(USSD_MENU);
  const [ussdInput, setUssdInput] = useState("");
  const [ussdOpen, setUssdOpen] = useState(false);

  const msisdn = account.msisdn ?? "tel:8801988000120";
  const filtered = useMemo(
    () => webhooks.filter((event) => filter === "all" || event.channel === filter),
    [filter, webhooks],
  );

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 2400);
  };

  const chargingEvent = (amount: number, externalTrxId: string, referenceId: string) => {
    addWebhook({
      path: "/api/applink/caas/charging-notification",
      channel: "caas",
      status: "200 OK · S1000",
      simulated: true,
      payload: {
        timeStamp:
          new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) +
          " " +
          new Date().toTimeString().slice(0, 5),
        TotalAmount: amount.toFixed(2),
        externalTrxId,
        balanceDue: "0",
        statusDetail: "Request was Successfully processed, Due amount fully paid.",
        currency: "BDT",
        version: "1.0",
        internalTrxId: `911${Date.now().toString().slice(-10)}`,
        paidAmount: amount.toFixed(2),
        referenceId,
        statusCode: "S1000",
      },
    });
  };

  const simulateOtp = () => {
    const code = generateOtp();
    addSms({
      direction: "in",
      peer: "21213",
      text: `[PitchMirror] Your verification code is ${code} for the BDT 5.00 practice pass. Valid for 5 minutes. Never share your OTP.`,
      status: "delivered",
    });
    setTab("sms");
    notify("OTP SMS delivered to the handset thread.");
  };

  const simulateCharge = () => {
    if (balance < 5) {
      notify("Insufficient balance — E1326.");
      return;
    }
    void api.simulatorCharge(5);
    const trx = uid("BL-TXN-");
    setBalance((value) => clamp(value - 5, 0, 9999));
    chargingEvent(5, trx, uid("EVAL-"));
    addSms({
      direction: "in",
      peer: "21213",
      text: `[Banglalink CaaS] Charged ${bdt(5)} for PitchMirror evaluation. Balance ${bdt(balance - 5)}. To stop weekly passes dial *121*4*2#.`,
      status: "delivered",
    });
    setTab("caas");
    notify("CaaS settled via charging notification.");
  };

  const pushUssdEvent = (message: string) => {
    addWebhook({
      path: "/api/applink/ussd/receive",
      channel: "ussd",
      status: "200 OK · S1000",
      simulated: true,
      payload: {
        version: "1.0",
        applicationId: "APP_XXXXXX",
        message,
        requestId: String(Date.now()),
        sessionId: ussdSession,
        ussdOperation: "mo-cont",
        sourceAddress: msisdn,
        encoding: "440",
        ack: "S1000",
      },
    });
  };

  const openUssd = () => {
    setUssdSession(uid("USSD-"));
    setUssdScreen(USSD_MENU);
    setUssdOpen(true);
    setTab("ussd");
  };

  const submitUssd = () => {
    const value = ussdInput.trim();
    if (!value) return;
    setUssdInput("");
    pushUssdEvent(value);

    if (value === "1") {
      setUssdScreen(
        subscription.active
          ? `Pass: ACTIVE\nRenews: ${subscription.renewsAt ? new Date(subscription.renewsAt).toLocaleDateString() : "—"}\nSession will now close.`
          : `No active weekly pass.\nBuy 1 run for BDT 5, or BDT 15/week.\nSession will now close.`,
      );
      return;
    }
    if (value === "2") {
      if (balance < 5) {
        setUssdScreen("Insufficient balance (E1326).\nSession will now close.");
        return;
      }
      const trx = uid("BL-USSD-");
      setBalance((current) => clamp(current - 5, 0, 9999));
      chargingEvent(5, trx, uid("USSD-"));
      addSms({
        direction: "in",
        peer: "21213",
        text: `[Banglalink CaaS] Charged ${bdt(5)} for one PitchMirror practice run. Balance ${bdt(balance - 5)}.`,
        status: "delivered",
      });
      setUssdScreen(`BDT 5.00 charged.\nOne practice run unlocked.\nSession will now close.`);
      return;
    }
    if (value === "3") {
      activateSubscription();
      addSms({
        direction: "in",
        peer: "21213",
        text: "[PitchMirror] Weekly Pass active: BDT 15.00/week. Text STOP PM to 21213 to cancel.",
        status: "delivered",
      });
      addWebhook({
        path: "/api/applink/subscription/notify",
        channel: "subscription",
        status: "200 OK · S1000",
        simulated: true,
        payload: {
          timeStamp: new Date().toISOString(),
          version: "1.0",
          applicationId: "APP_XXXXXX",
          password: "***redacted***",
          subscriberId: msisdn,
          frequency: "weekly",
          status: "REGISTERED",
        },
      });
      setUssdScreen("Weekly pass active.\nBDT 15.00/week.\nReply STOP PM anytime.\nSession will now close.");
      return;
    }
    if (value === "4") {
      stopSubscription();
      addWebhook({
        path: "/api/applink/subscription/notify",
        channel: "subscription",
        status: "200 OK · S1000",
        simulated: true,
        payload: {
          timeStamp: new Date().toISOString(),
          version: "1.0",
          applicationId: "APP_XXXXXX",
          password: "***redacted***",
          subscriberId: msisdn,
          frequency: "weekly",
          status: "UNREGISTERED",
        },
      });
      setUssdScreen("Auto-renewal stopped.\nNo further charges.\nSession will now close.");
      return;
    }
    if (value === "0") {
      setUssdScreen("Thank you.\nSession will now close.");
      return;
    }
    setUssdScreen(`Invalid option.\n\n${USSD_MENU}`);
  };

  const copyJson = (payload: unknown) => {
    void navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
    notify("Payload copied.");
  };

  const copyCurl = () => {
    const event = filtered[0];
    if (!event) {
      notify("No event to copy.");
      return;
    }
    const curl = `curl -sS -X POST "http://localhost:4000${event.path.split(" ")[0]}" \\\n  -H "Content-Type: application/json;charset=utf-8" \\\n  --max-time 15 \\\n  -d '${JSON.stringify(event.payload)}'`;
    void navigator.clipboard.writeText(curl);
    notify("cURL copied — replay it against your own handler.");
  };

  const replay = () => {
    const source = filtered.find((event) => event.channel === "caas");
    if (!source) {
      notify("No CaaS event in this filter.");
      return;
    }
    addWebhook({
      ...source,
      simulated: true,
      status: "200 OK · REPLAYED",
      payload: { ...source.payload, replayed: true, replayAt: new Date().toISOString() },
    });
    notify("Event replayed. Dedupe must collapse it.");
  };

  const replayEvent = (id: string) => {
    const source = webhooks.find((event) => event.id === id);
    if (!source) return;
    addWebhook({
      ...source,
      simulated: true,
      status: "200 OK · REPLAYED",
      payload: { ...source.payload, replayed: true, replayAt: new Date().toISOString() },
    });
    notify("Event replayed.");
  };

  return (
    <div className="space-y-5">
      <SectionHead
        eyebrow="BL AppLink sandbox environment"
        title="Carrier billing & USSD simulator"
        desc="Exercise CaaS, OTP, subscription and USSD flows without airtime. Every payload below matches the published contract."
        right={
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone="good">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" /> sandbox · zero real charges
            </Chip>
            <button
              onClick={() => {
                setBalance(142.5);
                setUssdScreen(USSD_MENU);
                notify("Sandbox session reset.");
              }}
              className="btn-outline px-3 py-2 text-[11px]"
            >
              <RotateCcw size={13} /> Reset
            </button>
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5">
          <div className="mx-auto w-full max-w-[390px] rounded-[40px] bg-surface-4/90 p-3 shadow-2xl">
            <div className="overflow-hidden rounded-[32px] bg-white shadow-inner">
              <div className="flex items-center justify-between px-5 pt-3 text-[11px] font-semibold text-ink">
                <span>11:45</span>
                <span className="metric text-[10px] font-bold text-primary">BL 4G</span>
              </div>

              <div className="mt-2 flex items-center justify-between bg-surface-2/80 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-primary text-white">
                    <Smartphone size={14} />
                  </span>
                  <div>
                    <p className="text-[11px] font-semibold leading-none text-ink">Banglalink handset</p>
                    <p className="metric text-[10px] text-muted">+880 {maskMsisdn(msisdn)}</p>
                  </div>
                </div>
                <span className="metric rounded bg-accent/10 px-2 py-0.5 text-[10px] font-semibold text-accent">
                  ৳{balance.toFixed(2)}
                </span>
              </div>

              <div className="px-3 py-2">
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-surface-3 p-1 text-[10px]">
                  {([
                    ["sms", "SMS", MessageSquare],
                    ["caas", "Consent", CreditCard],
                    ["ussd", "USSD", Hash],
                  ] as [Tab, string, typeof MessageSquare][]).map(([key, label, Icon]) => (
                    <button
                      key={key}
                      onClick={() => setTab(key)}
                      className={`flex items-center justify-center gap-1 rounded-lg py-1.5 font-semibold transition ${
                        tab === key ? "bg-white text-ink shadow-sm" : "text-muted"
                      }`}
                    >
                      <Icon size={12} /> {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-[440px] space-y-2 overflow-y-auto bg-surface p-3">
                {tab === "sms" ? (
                  <>
                    <p className="text-center text-[9px] uppercase tracking-wider text-soft">
                      shortcode 21213
                    </p>
                    {sms.map((event) => (
                      <div
                        key={event.id}
                        className={`rounded-2xl p-3 text-[11px] leading-snug shadow-sm ${
                          event.direction === "in"
                            ? "bg-white text-ink"
                            : "ml-8 bg-primary text-white"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-[10px] font-bold ${event.direction === "in" ? "text-primary" : "text-white/80"}`}>
                            {event.direction === "in" ? `${event.peer} · incoming` : "you → cohort"}
                          </span>
                          <span className={`metric text-[9px] ${event.direction === "in" ? "text-soft" : "text-white/60"}`}>
                            {new Date(event.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </span>
                        </div>
                        <p className="mt-1">{event.text}</p>
                        <p className={`metric mt-1 flex items-center gap-1 text-[9px] ${event.direction === "in" ? "text-accent" : "text-white/70"}`}>
                          <CheckCircle2 size={10} /> {event.status} · DLR
                        </p>
                      </div>
                    ))}
                  </>
                ) : null}

                {tab === "caas" ? (
                  <div className="space-y-2">
                    <div className="rounded-2xl bg-white p-4 text-center shadow-md">
                      <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-primary/10 text-primary">
                        <CreditCard size={22} />
                      </span>
                      <h3 className="mt-2 font-serif text-lg text-ink">Confirm cardless pay</h3>
                      <p className="text-[11px] text-muted">
                        Authorise Banglalink direct airtime deduction.
                      </p>
                      <div className="metric mt-2 space-y-1 rounded-lg bg-surface-2 p-2.5 text-left text-[10px]">
                        <p className="flex justify-between"><span className="text-muted">Merchant</span><span className="font-semibold text-ink">PitchMirror Ltd</span></p>
                        <p className="flex justify-between"><span className="text-muted">Item</span><span className="text-ink">Interview mock</span></p>
                        <p className="flex justify-between"><span className="text-muted">Amount</span><span className="font-bold text-primary">{bdt(5)}</span></p>
                        <p className="flex justify-between"><span className="text-muted">MSISDN</span><span className="text-ink">{maskMsisdn(msisdn)}</span></p>
                      </div>
                      <button onClick={simulateCharge} className="btn-primary mt-3 w-full py-2 text-[11px]">
                        Confirm {bdt(5)} deduction
                      </button>
                      <p className="mt-1.5 text-[9px] text-soft">Direct carrier token · no card stored</p>
                    </div>
                  </div>
                ) : null}

                {tab === "ussd" ? (
                  <div className="space-y-2">
                    {!ussdOpen ? (
                      <button onClick={openUssd} className="w-full rounded-2xl bg-ink p-4 text-left text-white">
                        <p className="text-[11px] font-semibold">Dial *121*4*2#</p>
                        <p className="metric mt-1 text-[10px] text-white/60">Open USSD self-care session</p>
                      </button>
                    ) : (
                      <>
                        <div className="rounded-2xl bg-ink p-3 text-white shadow-xl">
                          <div className="flex items-center justify-between">
                            <span className="metric text-[9px] font-semibold text-accent-soft">USSD DIALOG</span>
                            <span className="metric text-[9px] text-white/50">{ussdSession.slice(0, 14)}</span>
                          </div>
                          <pre className="metric mt-2 whitespace-pre-wrap text-[11px] leading-relaxed">{ussdScreen}</pre>
                          <div className="mt-2 flex items-center gap-1.5 rounded bg-white/10 px-2 py-1.5">
                            <span className="metric text-[11px] text-accent-soft">&gt;</span>
                            <input
                              value={ussdInput}
                              onChange={(event) => setUssdInput(event.target.value)}
                              onKeyDown={(event) => {
                                if (event.key === "Enter") submitUssd();
                              }}
                              placeholder="Enter option"
                              className="metric w-full bg-transparent text-[11px] text-white outline-none placeholder:text-white/40"
                            />
                          </div>
                          <div className="mt-2 grid grid-cols-2 gap-1.5">
                            <button onClick={() => setUssdOpen(false)} className="rounded bg-white/15 py-1.5 text-[10px]">
                              Close
                            </button>
                            <button onClick={submitUssd} className="rounded bg-primary py-1.5 text-[10px] font-semibold">
                              Send
                            </button>
                          </div>
                        </div>
                        <p className="metric rounded bg-surface-2 p-2 text-[9px] text-muted">
                          session {ussdSession.slice(-8)} · mt-cont / mt-fin · TTL 120s
                        </p>
                      </>
                    )}
                  </div>
                ) : null}
              </div>

              <div className="flex justify-center bg-surface py-2">
                <span className="h-1 w-28 rounded-full bg-ink/15" />
              </div>
            </div>
          </div>

          <Card className="p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-soft">
              Simulation triggers
            </p>
            <div className="mt-2 space-y-1.5">
              <button onClick={simulateOtp} className="flex w-full items-center justify-between rounded-lg bg-surface-2 px-3 py-2 text-[11px] font-semibold text-ink transition hover:bg-surface-3">
                <span className="flex items-center gap-1.5"><MessageSquare size={13} className="text-primary" /> Simulate OTP SMS</span>
                <span className="metric text-[9px] text-soft">S1000</span>
              </button>
              <button onClick={simulateCharge} className="flex w-full items-center justify-between rounded-lg bg-surface-2 px-3 py-2 text-[11px] font-semibold text-ink transition hover:bg-surface-3">
                <span className="flex items-center gap-1.5"><CreditCard size={13} className="text-accent" /> Trigger CaaS debit (−৳5)</span>
                <span className="metric text-[9px] text-accent">S1000</span>
              </button>
              <button onClick={openUssd} className="flex w-full items-center justify-between rounded-lg bg-surface-2 px-3 py-2 text-[11px] font-semibold text-ink transition hover:bg-surface-3">
                <span className="flex items-center gap-1.5"><Hash size={13} /> Open USSD menu</span>
                <span className="metric text-[9px] text-soft">session</span>
              </button>
            </div>
          </Card>
        </div>

        <div className="space-y-3 lg:col-span-7">
          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-primary/10 text-primary">
                  <Terminal size={17} />
                </span>
                <div>
                  <h2 className="flex items-center gap-2 font-serif text-xl text-ink">
                    Live AppLink webhook inspector
                    <Chip>{filtered.length} events</Chip>
                  </h2>
                  <p className="text-[11px] text-muted">
                    {online ? "Connected to local API" : "Local demo stream"} · masks applied before insert
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1.5 rounded-full bg-accent/10 px-2.5 py-1 text-[10px] font-semibold text-accent">
                  <Lock size={11} /> no signature · IP allowlist
                </span>
                <button onClick={clearWebhooks} className="rounded p-1.5 text-soft hover:bg-surface-3" aria-label="Clear inspector">
                  <Trash2 size={15} />
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1 rounded-full bg-surface-3 p-1 text-[10px]">
                {(["all", "caas", "sms", "subscription", "ussd"] as Filter[]).map((key) => (
                  <button
                    key={key}
                    onClick={() => setFilter(key)}
                    className={`rounded-full px-2.5 py-1 font-semibold transition ${
                      filter === key ? "bg-white text-ink shadow-sm" : "text-muted"
                    }`}
                  >
                    {key === "all" ? "All" : key.charAt(0).toUpperCase() + key.slice(1)}
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5">
                <button onClick={copyCurl} className="btn-ghost px-2.5 py-1.5 text-[10px]">
                  <Copy size={12} /> cURL
                </button>
                <button onClick={replay} className="btn-primary px-2.5 py-1.5 text-[10px]">
                  <RotateCcw size={12} /> Replay
                </button>
              </div>
            </div>
          </Card>

          <div className="space-y-2">
            {filtered.map((event) => (
              <div key={event.id} className="rounded-xl bg-white/80 p-3 shadow-sm backdrop-blur">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-primary px-1.5 py-0.5 text-[9px] font-bold text-white">POST</span>
                    <span className="metric text-[11px] text-ink">{event.path}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Chip tone={event.status.includes("S1000") || event.status.includes("200") ? "good" : "primary"}>
                      {event.status}
                    </Chip>
                    <span className="metric text-[9px] text-soft">
                      {new Date(event.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                    </span>
                  </div>
                </div>
                <div className="relative mt-2 rounded-lg bg-surface-2 p-2.5">
                  <button
                    onClick={() => copyJson(event.payload)}
                    className="absolute right-1.5 top-1.5 flex items-center gap-1 rounded bg-white px-1.5 py-0.5 text-[9px] text-muted"
                  >
                    <Copy size={10} /> copy
                  </button>
                  <pre className="metric max-h-44 overflow-auto whitespace-pre-wrap text-[10px] leading-relaxed text-ink">
                    {JSON.stringify(event.payload, null, 2)}
                  </pre>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[9px] text-soft">
                  <span>
                    {event.simulated ? "simulation trigger" : "carrier event"} · dedupe on documented key
                  </span>
                  <button onClick={() => replayEvent(event.id)} className="flex items-center gap-1 text-primary">
                    <RotateCcw size={10} /> replay
                  </button>
                </div>
              </div>
            ))}
            {filtered.length === 0 ? (
              <Card className="py-8 text-center text-[12px] text-muted">No events in this filter.</Card>
            ) : null}
          </div>

          <Card className="p-3">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-ink">
              <ShieldCheck size={14} className="text-accent" /> Contract reminders
            </p>
            <ul className="mt-1.5 space-y-1 text-[10px] leading-relaxed text-muted">
              <li>· HTTP 200 never means success — branch on statusCode.</li>
              <li>· Charging notification carries paidAmount and balanceDue; partial payments do not unlock.</li>
              <li>· Subscriber notification carries the API password — redacted before insert.</li>
              <li>· Payment unlocks and subscription state are simulated in this browser only.</li>
            </ul>
          </Card>
        </div>
      </div>

      <Toast message={toast} />
    </div>
  );
}
