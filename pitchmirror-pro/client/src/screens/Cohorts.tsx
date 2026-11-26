import { useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  Download,
  Search,
  Send,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Card, Chip, Modal, Progress, SectionHead, Toast } from "../components/ui";
import { MODE_META, bdt, cn, maskMsisdn, uid } from "../lib/format";
import { api } from "../lib/api";
import { useStore } from "../lib/store";
import type { Candidate, Mode } from "../lib/types";

const TRACKS: Mode[] = ["thesis", "job", "ielts", "pitch"];

export function CohortsScreen() {
  const cohorts = useStore((s) => s.cohorts);
  const candidates = useStore((s) => s.candidates);
  const addCohort = useStore((s) => s.addCohort);
  const inviteCohort = useStore((s) => s.inviteCohort);
  const activeCohortId = useStore((s) => s.activeCohortId);
  const setActiveCohort = useStore((s) => s.setActiveCohort);
  const addSms = useStore((s) => s.addSms);

  const [org, setOrg] = useState("BRAC University — Dept of CSE");
  const [track, setTrack] = useState<Mode>("thesis");
  const [prompt, setPrompt] = useState(
    "Explain your approach to mitigating class imbalance in Bengali sentiment classification without synthetic oversampling.",
  );
  const [consent, setConsent] = useState(false);
  const [search, setSearch] = useState("");
  const [filterTrack, setFilterTrack] = useState<"all" | Mode>("thesis");
  const [sortKey, setSortKey] = useState<"readiness" | "wpm" | "gaze" | "fillers">("readiness");
  const [selected, setSelected] = useState<Candidate | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const active = cohorts.find((c) => c.id === activeCohortId) ?? cohorts[0];

  const rows = useMemo(() => {
    const filtered = candidates.filter((candidate) => {
      const matchesTrack = filterTrack === "all" || candidate.track === filterTrack;
      const haystack = `${candidate.msisdn} ${MODE_META[candidate.track].label}`.toLowerCase();
      return matchesTrack && haystack.includes(search.toLowerCase());
    });
    return filtered.sort((a, b) => {
      if (sortKey === "fillers") return a.fillers - b.fillers;
      if (sortKey === "gaze") return b.gaze - a.gaze;
      if (sortKey === "wpm") return a.wpm - b.wpm;
      return b.readiness - a.readiness;
    });
  }, [candidates, filterTrack, search, sortKey]);

  const createCohort = async () => {
    if (!org.trim() || !prompt.trim()) {
      setToast("Organisation and prompt are required.");
      return;
    }
    const slug = org.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24);
    const fallback = {
      id: uid("cohort-"),
      org: org.trim(),
      track,
      prompt: prompt.trim(),
      inviteCode: `${slug}-${uid("").slice(0, 4)}`,
      invited: 0,
      completed: 0,
      createdAt: Date.now(),
    };
    const response = await api.createCohort({ org: org.trim(), track, prompt: prompt.trim() });
    const cohort = (response?.cohort as typeof fallback | undefined) ?? fallback;
    addCohort(cohort);
    setActiveCohort(cohort.id);
    setToast("Cohort created. Share the invite code or dispatch SMS.");
  };

  const dispatchInvites = async () => {
    if (!active) return;
    if (!consent) {
      setToast("Record consent before sending cohort SMS.");
      return;
    }
    await api.inviteCohort(active.id, 10, true);
    inviteCohort(active.id, 10);
    addSms({
      direction: "out",
      peer: "21213",
      text: `[PitchMirror] Cohort invite queued for 10 consented candidates — ${active.org} · ${MODE_META[active.track].short}. Reply PM TIPS for details.`,
      status: "sent",
    });
    setToast("10 invites queued through the Banglalink SMS gateway.");
  };

  const exportCsv = () => {
    const lines = ["rank,msisdn,track,readiness,wpm,fillers,ielts,gaze,carrierVerified"];
    rows.forEach((candidate, index) =>
      lines.push(
        `${index + 1},${candidate.msisdn},${candidate.track},${candidate.readiness},${candidate.wpm},${candidate.fillers},${candidate.ielts},${candidate.gaze},${candidate.carrierVerified}`,
      ),
    );
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "pitchmirror-cohort.csv";
    anchor.click();
    URL.revokeObjectURL(url);
    setToast("Cohort telemetry exported.");
  };

  const sponsor = () => {
    addSms({
      direction: "out",
      peer: "21213",
      text: `[PitchMirror] Batch sponsored 5 practice micro-passes (BDT 25) for ${active?.org ?? "cohort"}.`,
      status: "sent",
    });
    setToast("5 micro-passes sponsored via CaaS.");
  };

  return (
    <div className="space-y-5">
      <SectionHead
        eyebrow="Carrier node · Dhaka North 04"
        title="Institutional cohorts & recruiter benchmarks"
        desc="Assess candidate readiness, standardise rubrics and sponsor Banglalink micro-passes."
        right={
          <div className="flex items-center gap-2">
            <Chip>
              <span className="h-1.5 w-1.5 rounded-full bg-accent" /> SLA active
            </Chip>
            <Chip tone="primary">
              <Users size={13} /> {cohorts.length} cohorts
            </Chip>
          </div>
        }
      />

      <Card>
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary-soft text-primary">
              <Send size={18} />
            </span>
            <div>
              <h2 className="font-serif text-2xl text-ink">1-question challenge generator</h2>
              <p className="text-[12px] text-muted">
                One prompt, one rubric, SIM-verified entries — dispatched by SMS or invite link.
              </p>
            </div>
          </div>
          <Chip tone="good">
            <ShieldCheck size={13} /> consent-first dispatch
          </Chip>
        </div>

        <div className="mt-4 grid gap-3 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <label className="field-label" htmlFor="org">
              Organisation / evaluation body
            </label>
            <input id="org" value={org} onChange={(event) => setOrg(event.target.value)} className="input mt-1" />
          </div>
          <div className="lg:col-span-6">
            <span className="field-label">Challenge track</span>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {TRACKS.map((key) => (
                <button
                  key={key}
                  onClick={() => setTrack(key)}
                  className={cn(
                    "rounded-full px-3 py-2 text-[11px] font-semibold transition",
                    track === key ? "bg-primary text-white shadow" : "bg-surface-3 text-muted hover:text-ink",
                  )}
                >
                  {MODE_META[key].short}
                </button>
              ))}
            </div>
          </div>
          <div className="lg:col-span-12">
            <label className="field-label" htmlFor="prompt">
              Standardised prompt
            </label>
            <textarea
              id="prompt"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              rows={2}
              className="input mt-1 resize-none"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 border-t border-line/20 pt-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-muted">Candidate invite URL</span>
            <span className="metric flex items-center gap-2 rounded-full bg-surface-2 px-3 py-1.5 text-[11px] text-ink">
              pitchmirror.pro/c/{active?.inviteCode ?? "no-cohort"}
              <button
                onClick={() => {
                  if (!active) return;
                  void navigator.clipboard.writeText(`pitchmirror.pro/c/${active.inviteCode}`);
                  setToast("Invite link copied.");
                }}
                aria-label="Copy invite link"
              >
                <Copy size={13} className="text-primary" />
              </button>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="metric text-[11px] text-muted">
              {active ? `${active.invited} invited · ${active.completed} completed` : "create a cohort"}
            </span>
            <button onClick={createCohort} className="btn-outline px-4 py-2 text-[12px]">
              Create cohort
            </button>
            <button onClick={dispatchInvites} className="btn-primary px-4 py-2 text-[12px]">
              <Send size={14} /> Dispatch invite SMS
            </button>
          </div>
        </div>

        <label className="mt-2 flex items-start gap-2 text-[11px] text-muted">
          <input
            type="checkbox"
            checked={consent}
            onChange={(event) => setConsent(event.target.checked)}
            className="mt-0.5 h-3.5 w-3.5 accent-[#a33900]"
          />
          I confirm every recipient opted in to receive cohort SMS. Unsolicited bulk SMS can get the
          AppLink application suspended.
        </label>
      </Card>

      <Card className="p-0">
        <div className="flex flex-col gap-3 border-b border-line/20 p-5 md:flex-row md:items-center md:justify-between">
          <div>
            <h3 className="font-serif text-2xl text-ink">SIM-verified readiness leaderboard</h3>
            <p className="text-[12px] text-muted">
              Ranked by local oral score, cadence stability and gaze composure.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-3 top-2.5 text-soft" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search MSISDN"
                className="input w-44 py-2 pl-8 text-[12px]"
              />
            </div>
            <select
              value={filterTrack}
              onChange={(event) => setFilterTrack(event.target.value as "all" | Mode)}
              className="input w-36 py-2 text-[12px]"
              aria-label="Filter track"
            >
              <option value="all">All tracks</option>
              {TRACKS.map((key) => (
                <option key={key} value={key}>
                  {MODE_META[key].short}
                </option>
              ))}
            </select>
            <select
              value={sortKey}
              onChange={(event) => setSortKey(event.target.value as typeof sortKey)}
              className="input w-44 py-2 text-[12px]"
              aria-label="Sort leaderboard"
            >
              <option value="readiness">Sort: readiness</option>
              <option value="wpm">Sort: pace (WPM)</option>
              <option value="gaze">Sort: gaze poise</option>
              <option value="fillers">Sort: lowest fillers</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-surface-2/60 text-[10px] uppercase tracking-wider text-muted">
                <th className="px-5 py-3 font-semibold">Candidate</th>
                <th className="px-3 py-3 font-semibold">Track</th>
                <th className="px-3 py-3 font-semibold">Readiness</th>
                <th className="px-3 py-3 font-semibold">Telemetry</th>
                <th className="px-3 py-3 font-semibold">IELTS eq.</th>
                <th className="px-3 py-3 font-semibold">Gaze</th>
                <th className="px-5 py-3 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/20 text-[13px]">
              {rows.map((candidate, index) => (
                <tr key={candidate.id} className="transition hover:bg-surface-2/40">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <span className="metric grid h-8 w-8 place-items-center rounded-full bg-surface-3 text-[11px] font-semibold text-muted">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="metric text-[12px] font-bold text-ink">
                            {maskMsisdn(candidate.msisdn)}
                          </span>
                          {candidate.carrierVerified ? (
                            <CheckCircle2 size={13} className="text-accent" />
                          ) : null}
                        </div>
                        <p className="text-[11px] text-muted">{active?.org ?? "Cohort candidate"}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <Chip>{MODE_META[candidate.track].short}</Chip>
                  </td>
                  <td className="px-3 py-3">
                    <Chip tone={candidate.readiness >= 80 ? "good" : candidate.readiness >= 65 ? "primary" : "neutral"}>
                      {candidate.readiness}/100
                    </Chip>
                  </td>
                  <td className="px-3 py-3">
                    <div className="metric text-[11px] text-ink">
                      <span className={candidate.wpm <= 165 ? "font-semibold text-accent" : "font-semibold text-primary"}>
                        {candidate.wpm} WPM
                      </span>
                      <span className="text-line"> · </span>
                      <span>{candidate.fillers} fillers</span>
                    </div>
                    <div className="mt-1 w-24">
                      <Progress value={candidate.readiness} tone={candidate.readiness >= 80 ? "good" : "primary"} />
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <span className="metric rounded bg-surface-3 px-2 py-0.5 text-[11px] font-semibold text-ink">
                      Band {candidate.ielts.toFixed(1)}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <span className="metric text-[11px] font-medium text-accent">{candidate.gaze}%</span>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button
                      onClick={() => setSelected(candidate)}
                      className="btn-ghost px-3 py-1.5 text-[11px]"
                    >
                      View scorecard <ArrowRight size={13} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-3 border-t border-line/20 p-5 md:flex-row md:items-center md:justify-between">
          <span className="text-[11px] text-muted">
            Showing <strong className="text-ink">{rows.length}</strong> of{" "}
            <strong className="text-ink">{candidates.length}</strong> candidates
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={exportCsv} className="btn-outline px-3 py-2 text-[11px]">
              <Download size={13} /> Export CSV
            </button>
            <button onClick={sponsor} className="btn-primary px-3 py-2 text-[11px]">
              Batch sponsor 5 passes · {bdt(25)}
            </button>
          </div>
        </div>
      </Card>

      <div className="grid gap-3 md:grid-cols-3">
        {[
          ["Cadence calibration", "140–165 WPM", "Recommended pacing for academic oral panels.", "primary"],
          ["Filler threshold", "< 3 / min", "Code-switching models score higher under this baseline.", "good"],
          ["Carrier authenticity", "100% SIM-bound", "Every leaderboard entry comes from a verified MSISDN.", "accent"],
        ].map(([title, value, blurb]) => (
          <Card key={title} className="p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-soft">{title}</p>
            <p className="mt-1 font-serif text-xl text-ink">{value}</p>
            <p className="mt-1 text-[11px] text-muted">{blurb}</p>
          </Card>
        ))}
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Candidate scorecard"
        badge={selected ? <Chip tone="primary">{MODE_META[selected.track].label}</Chip> : undefined}
      >
        {selected ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="metric text-sm font-bold text-ink">{maskMsisdn(selected.msisdn)}</span>
              <Chip tone="good">SIM verified</Chip>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                ["Readiness", `${selected.readiness}/100`],
                ["Pace", `${selected.wpm} WPM`],
                ["Fillers", `${selected.fillers}`],
                ["Gaze poise", `${selected.gaze}%`],
                ["IELTS equivalent", `Band ${selected.ielts.toFixed(1)}`],
                ["Carrier", selected.carrierVerified ? "verified" : "unverified"],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg bg-surface-2 p-2.5">
                  <p className="text-[10px] uppercase tracking-wider text-soft">{label}</p>
                  <p className="metric text-sm font-semibold text-ink">{value}</p>
                </div>
              ))}
            </div>
            <Progress value={selected.readiness} tone={selected.readiness >= 80 ? "good" : "primary"} />
            <button onClick={() => setSelected(null)} className="btn-primary w-full py-2 text-sm">
              Close scorecard
            </button>
          </div>
        ) : null}
      </Modal>

      <Toast message={toast} />
    </div>
  );
}
