import { useEffect, useState } from "react";
import {
  ArrowRight,
  Building2,
  Copy,
  GraduationCap,
  Link2,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  Share2,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { Card, Chip } from "../components/ui";
import { api } from "../lib/api";
import {
  completeEmailSignIn,
  firebaseEnabled,
  googleIdToken,
  sendEmailSignInLink,
} from "../lib/firebase";
import { cn, normaliseMsisdn } from "../lib/format";
import { navigate } from "../lib/router";

interface Membership {
  org_id: string;
  role: string;
  status: string;
  name: string;
}

interface MemberRow {
  user_id: number;
  role: string;
  status: string;
  display: string;
  self: boolean;
}

interface MentorReport {
  id: string;
  user_id: number;
  readiness_score: number | null;
  created_at: string;
  cohort_id: string;
  cohort_name: string;
}

interface Overview {
  members: Array<{ role: string; n: number }>;
  sharedReports: number;
  averageReadiness: number | null;
}

interface Me {
  id: number;
  msisdn: string;
  email: string | null;
  firebase: boolean;
}

function roleLabel(role: string): string {
  return role.replace("org_", "");
}

function initials(value: string): string {
  if (value.startsWith("tel:")) return value.replace(/\D/g, "").slice(-2);
  const base = value.includes("@") ? value.split("@")[0] : value;
  const parts = base.replace(/[^a-zA-Z0-9]/g, " ").trim().split(/\s+/).filter(Boolean);
  if (parts.length > 1) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return base.slice(0, 2).toUpperCase();
}

function memberTone(role: string): string {
  if (role === "org_admin") return "bg-primary-soft/60 text-primary";
  if (role === "org_mentor") return "bg-accent-soft/35 text-accent";
  return "bg-surface-3 text-muted";
}

function HeroStat({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Users;
  label: string;
  value: number;
}) {
  return (
    <div className="rounded-2xl border border-white/80 bg-white/75 p-3 text-left shadow-sm">
      <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.12em] text-soft">
        <Icon size={12} className="text-primary" /> {label}
      </p>
      <p className="metric mt-1 text-2xl font-semibold text-ink">{value}</p>
    </div>
  );
}

export function OrgScreen({ onStartPractice }: { onStartPractice?: () => void } = {}) {
  const [me, setMe] = useState<Me | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [mentorReports, setMentorReports] = useState<MentorReport[]>([]);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [emailSent, setEmailSent] = useState(false);
  const [phone, setPhone] = useState("tel:880");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [demoOtp, setDemoOtp] = useState<string | null>(null);
  const [orgName, setOrgName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [showInvite, setShowInvite] = useState(false);
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [generatedRole, setGeneratedRole] = useState("org_learner");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const org = memberships[0];
  const isAdmin = org?.role === "org_admin";
  const isMentor = org?.role === "org_mentor";

  const load = async () => {
    setLoading(true);
    const pendingInvite = window.localStorage.getItem("pm.invite.code");
    if (pendingInvite) setJoinCode(pendingInvite);
    const meResponse = await api.me();
    const signed = meResponse?.statusCode === "S1000" && Boolean(meResponse.user);
    setSignedIn(signed);
    setMe(meResponse?.user ?? null);
    if (!signed) {
      setMemberships([]);
      setLoading(false);
      return;
    }
    const mine = await api.myOrgs();
    const next = mine?.memberships ?? [];
    setMemberships(next);
    const first = next[0];
    if (first) window.localStorage.removeItem("pm.invite.code");
    if (first?.role === "org_admin") {
      const [ov, mem] = await Promise.all([
        api.orgOverview(first.org_id),
        api.orgMembers(first.org_id),
      ]);
      setOverview(ov?.overview ?? null);
      setMembers(mem?.members ?? []);
    }
    if (first?.role === "org_mentor") {
      const queue = await api.mentorReports();
      setMentorReports(queue?.reports ?? []);
    }
    setLoading(false);
  };

  const finishFirebase = async (idToken: string | null) => {
    if (!idToken) return;
    setBusy(true);
    const response = await api.firebaseLogin(idToken);
    setBusy(false);
    if (response?.statusCode === "S1000") {
      setMessage("Signed in.");
      await load();
    } else {
      setMessage(response?.statusDetail ?? "Firebase sign-in failed.");
    }
  };

  const signInWithGoogle = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await finishFirebase(await googleIdToken());
    } catch (error) {
      setBusy(false);
      setMessage(error instanceof Error ? error.message : "Google sign-in failed.");
    }
  };

  const emailSignIn = async () => {
    if (!email.trim()) return;
    setBusy(true);
    setMessage(null);
    try {
      await sendEmailSignInLink(email.trim(), joinCode.trim().toUpperCase() || undefined);
      setEmailSent(true);
      setMessage("Check your inbox for the sign-in link.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not send the link.");
    } finally {
      setBusy(false);
    }
  };

  const sendOtp = async () => {
    setBusy(true);
    setMessage(null);
    const response = await api.requestOtp(normaliseMsisdn(phone) ?? "");
    setBusy(false);
    if (response?.statusCode === "S1000") {
      setOtpSent(true);
      setDemoOtp(typeof response.demoOtp === "string" ? response.demoOtp : null);
      setMessage("OTP sent.");
    } else {
      setMessage(response?.statusDetail ?? "Could not send OTP.");
    }
  };

  const verifyOtp = async () => {
    setBusy(true);
    const response = await api.verifyOtp(normaliseMsisdn(phone) ?? "", otp);
    setBusy(false);
    if (response?.statusCode === "S1000") {
      setMessage("Signed in.");
      await load();
    } else {
      setMessage(response?.statusDetail ?? "OTP verification failed.");
    }
  };

  useEffect(() => {
    if (!firebaseEnabled) return;
    let cancelled = false;
    void completeEmailSignIn()
      .then((token) => {
        if (!cancelled) void finishFirebase(token);
      })
      .catch((error) => {
        if (!cancelled) {
          setMessage(error instanceof Error ? error.message : "Email link sign-in failed.");
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const createOrg = async () => {
    setBusy(true);
    const response = await api.createOrg({ name: orgName.trim() });
    setBusy(false);
    if (response?.statusCode === "S1000") {
      setOrgName("");
      setMessage("Institution created.");
      await load();
    } else {
      setMessage(response?.statusDetail ?? "Could not create institution.");
    }
  };

  const joinOrg = async () => {
    setBusy(true);
    const response = await api.acceptOrgInvite(joinCode.trim().toUpperCase());
    setBusy(false);
    if (response?.statusCode === "S1000") {
      window.localStorage.removeItem("pm.invite.code");
      setJoinCode("");
      setMessage(`Joined ${response.org?.name ?? "institution"}.`);
      await load();
    } else {
      setMessage(response?.statusDetail ?? "Could not join.");
    }
  };

  const generateInvite = async (role: string) => {
    if (!org) return;
    setBusy(true);
    setShowInvite(true);
    setGeneratedCode(null);
    setGeneratedRole(role);
    const response = await api.createOrgInvite(org.org_id, { role });
    setBusy(false);
    if (response?.statusCode === "S1000" && response.invite) {
      setGeneratedCode(response.invite.code);
    } else {
      setMessage(response?.statusDetail ?? "Could not create invite.");
      setShowInvite(false);
    }
  };

  const copyCode = async () => {
    if (!generatedCode) return;
    try {
      await navigator.clipboard.writeText(generatedCode);
      setMessage("Invite code copied.");
    } catch {
      setMessage("Copy failed. Select the code manually.");
    }
  };

  const copyInviteLink = async () => {
    if (!generatedCode) return;
    const link = `${window.location.origin}/?invite=${generatedCode}`;
    try {
      await navigator.clipboard.writeText(link);
      setMessage("Invite link copied.");
    } catch {
      setMessage("Copy failed. Select the link manually.");
    }
  };

  const removeMember = async (userId: number) => {
    if (!org) return;
    if (!window.confirm("Remove this person from the institution?")) return;
    setBusy(true);
    const response = await api.removeOrgMember(org.org_id, userId);
    setBusy(false);
    setMessage(response?.statusDetail ?? "Member removed.");
    if (response?.statusCode === "S1000") await load();
  };

  const signOut = async () => {
    await api.logout();
    setSignedIn(false);
    setMe(null);
    setMemberships([]);
    setMembers([]);
    setMentorReports([]);
    setOverview(null);
    setMessage("Signed out.");
  };

  if (loading) {
    return (
      <Card className="py-12 text-center">
        <Loader2 className="mx-auto animate-spin text-primary" size={22} />
        <p className="mt-2 text-[12px] font-semibold text-muted">Loading institution…</p>
      </Card>
    );
  }

  if (!signedIn) {
    return (
      <div className="mx-auto w-full max-w-md space-y-3">
        <Card>
          <h2 className="font-serif text-2xl text-ink">Sign in</h2>
          <p className="mt-1 text-[12px] font-semibold text-muted">
            Use Google, an email link, or your Banglalink number.
          </p>

          {firebaseEnabled ? (
            <>
              <button
                onClick={() => void signInWithGoogle()}
                disabled={busy}
                className="btn-primary mt-3 w-full py-2.5 text-[12px]"
              >
                {busy ? <Loader2 size={14} className="animate-spin" /> : <LogIn size={14} />}
                Continue with Google
              </button>
              <div className="mt-2 flex gap-2">
                <input
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setEmailSent(false);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") void emailSignIn();
                  }}
                  className="input"
                  placeholder="you@institution.edu"
                  type="email"
                />
                <button
                  onClick={() => void emailSignIn()}
                  disabled={busy || !email.includes("@")}
                  className="btn-ghost px-3 text-[11px]"
                >
                  <Mail size={14} /> Email link
                </button>
              </div>
              {emailSent ? (
                <p className="mt-1 text-[11px] font-semibold text-accent">
                  Open the link in this browser.
                </p>
              ) : null}
              <div className="my-3 flex items-center gap-2">
                <span className="h-px flex-1 bg-line/60" />
                <span className="text-[10px] font-bold uppercase tracking-wider text-soft">
                  or phone
                </span>
                <span className="h-px flex-1 bg-line/60" />
              </div>
            </>
          ) : null}

          <input
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            className="input mt-3"
            placeholder="tel:8801XXXXXXXXX"
          />
          <button
            onClick={() => void sendOtp()}
            disabled={busy}
            className="btn-primary mt-2 w-full py-2 text-[12px]"
          >
            Send OTP
          </button>
          {otpSent ? (
            <div className="mt-2 flex gap-2">
              <input
                value={otp}
                onChange={(event) => setOtp(event.target.value)}
                className="input"
                placeholder="6-digit code"
              />
              <button
                onClick={() => void verifyOtp()}
                disabled={busy}
                className="btn-primary px-3 py-2 text-[12px]"
              >
                Verify
              </button>
            </div>
          ) : null}
          {demoOtp ? (
            <p className="mt-1 text-[11px] text-soft">
              Demo OTP: <span className="metric">{demoOtp}</span>
            </p>
          ) : null}

          <p className="mt-3 text-[11px] font-semibold text-muted">
            After sign-in, create an institution or enter an invite code.
          </p>
        </Card>
        {message ? (
          <p className="text-center text-[11px] font-semibold text-muted">{message}</p>
        ) : null}
      </div>
    );
  }

  if (!org) {
    return (
      <div className="mx-auto w-full max-w-md space-y-3">
        <Card>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif text-2xl text-ink">Join an institution</h2>
            <button
              onClick={() => void signOut()}
              className="btn-ghost px-2 py-1 text-[10px]"
            >
              <LogOut size={12} /> Sign out
            </button>
          </div>
          <p className="mt-1 text-[11px] font-semibold text-muted">
            Signed in as {me?.email ?? me?.msisdn}
          </p>
          <div className="mt-3 flex gap-2">
            <input
              value={joinCode}
              onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
              className="input metric tracking-widest"
              placeholder="INVITE CODE"
            />
            <button
              onClick={() => void joinOrg()}
              disabled={busy || joinCode.trim().length < 6}
              className="btn-primary px-3 py-2 text-[12px]"
            >
              Join
            </button>
          </div>

          <div className="my-4 flex items-center gap-2">
            <span className="h-px flex-1 bg-line/60" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-soft">or</span>
            <span className="h-px flex-1 bg-line/60" />
          </div>

          <div className="flex gap-2">
            <input
              value={orgName}
              onChange={(event) => setOrgName(event.target.value)}
              className="input"
              placeholder="Institution name"
            />
            <button
              onClick={() => void createOrg()}
              disabled={busy || orgName.trim().length < 2}
              className="btn-primary px-3 py-2 text-[12px]"
            >
              <Building2 size={14} />
            </button>
          </div>
          <p className="mt-2 text-[11px] text-muted">
            Creating one makes you the admin.
          </p>
        </Card>
        {message ? (
          <p className="text-center text-[11px] font-semibold text-muted">{message}</p>
        ) : null}
      </div>
    );
  }

  const activeMembers = members.filter((member) => member.status === "active");
  const sharedCount = overview?.sharedReports ?? 0;
  const learnerCount = activeMembers.filter((member) => member.role === "org_learner").length;
  const mentorCount = activeMembers.filter((member) => member.role === "org_mentor").length;
  const summary = isAdmin
    ? `${activeMembers.length} ${activeMembers.length === 1 ? "person" : "people"} · ${sharedCount} shared report${sharedCount === 1 ? "" : "s"}`
    : isMentor
      ? `${mentorReports.length} shared report${mentorReports.length === 1 ? "" : "s"}`
      : "Your reports stay private until you share them.";

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <div className="relative overflow-hidden rounded-[28px] border border-white/80 bg-white/55 p-5 shadow-[0_18px_40px_-28px_rgba(26,28,27,0.32)] backdrop-blur-sm">
        <span className="pointer-events-none absolute -right-10 -top-16 h-40 w-40 rounded-full bg-accent-soft/30 blur-2xl" />
        <span className="pointer-events-none absolute -bottom-16 left-10 h-36 w-36 rounded-full bg-primary-soft/45 blur-2xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary text-white shadow-[0_5px_0_var(--color-primary-depth)]">
              <Building2 size={22} />
            </span>
            <div className="min-w-0">
              <p className="eyebrow">Institution</p>
              <h1 className="truncate font-serif text-3xl text-ink">{org.name}</h1>
              <p className="mt-1 text-[12px] font-semibold text-muted">{summary}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Chip tone="primary">{roleLabel(org.role)}</Chip>
            <button
              onClick={() => void signOut()}
              className="btn-ghost px-2 py-1 text-[10px]"
            >
              <LogOut size={12} /> Sign out
            </button>
          </div>
        </div>

        {isAdmin ? (
          <div className="relative mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <HeroStat icon={Users} label="People" value={activeMembers.length} />
            <HeroStat icon={GraduationCap} label="Learners" value={learnerCount} />
            <HeroStat icon={UserCheck} label="Mentors" value={mentorCount} />
            <HeroStat icon={Share2} label="Shared" value={sharedCount} />
          </div>
        ) : null}
      </div>

      {isAdmin ? (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="font-serif text-xl text-ink">People</h2>
              <Chip>{activeMembers.length}</Chip>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => void generateInvite("org_learner")}
                disabled={busy}
                className="btn-primary px-3 py-1.5 text-[10px] sm:text-[11px]"
              >
                <UserPlus size={13} /> Invite learner
              </button>
              <button
                onClick={() => void generateInvite("org_mentor")}
                disabled={busy}
                className="btn-ghost px-3 py-1.5 text-[10px] sm:text-[11px]"
              >
                <UserPlus size={13} /> Invite mentor
              </button>
            </div>
          </div>

          {showInvite ? (
            <div className="mt-3 rounded-2xl border-2 border-dashed border-primary/20 bg-primary-soft/20 p-3">
              {generatedCode ? (
                <>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-soft">
                    Invite {roleLabel(generatedRole)}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="metric text-xl font-semibold tracking-[0.2em] text-ink">
                      {generatedCode}
                    </span>
                    <button
                      onClick={() => void copyInviteLink()}
                      className="btn-primary px-2.5 py-1 text-[11px]"
                    >
                      <Link2 size={12} /> Copy link
                    </button>
                    <button
                      onClick={() => void copyCode()}
                      className="btn-ghost px-2.5 py-1 text-[11px]"
                    >
                      <Copy size={12} /> Copy code
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-muted">
                    Valid 14 days. One use. The link opens institution sign-in, then the code is
                    filled in automatically.
                  </p>
                  <button
                    onClick={() => {
                      setShowInvite(false);
                      setGeneratedCode(null);
                    }}
                    className="btn-ghost mt-2 px-2 py-1 text-[10px]"
                  >
                    Close
                  </button>
                </>
              ) : (
                <p className="flex items-center gap-2 text-[12px] text-muted">
                  <Loader2 size={13} className="animate-spin" /> Generating code…
                </p>
              )}
            </div>
          ) : null}

          <div className="mt-2 space-y-1">
            {activeMembers.length === 0 ? (
              <p className="py-3 text-[12px] text-muted">No people yet. Invite a mentor or learner.</p>
            ) : (
              activeMembers.map((member) => (
                <div
                  key={`${member.user_id}-${member.role}`}
                  className="group flex items-center gap-3 rounded-2xl px-2 py-2.5 transition hover:bg-surface-2/70"
                >
                  <span
                    className={cn(
                      "grid h-9 w-9 shrink-0 place-items-center rounded-full text-[10px] font-black tracking-tight",
                      memberTone(member.role),
                    )}
                  >
                    {initials(member.display)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-semibold text-ink">{member.display}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-[9px] font-bold uppercase tracking-[0.12em] text-soft">
                      {roleLabel(member.role)}
                      {member.self ? (
                        <span className="rounded-full bg-surface-3 px-1.5 py-0.5 text-[8px] text-muted">
                          you
                        </span>
                      ) : null}
                    </p>
                  </div>
                  {!member.self ? (
                    <button
                      onClick={() => void removeMember(member.user_id)}
                      disabled={busy}
                      className="rounded-full p-2 text-soft transition hover:bg-danger-soft hover:text-danger"
                      aria-label={`Remove ${member.display}`}
                      title="Remove"
                    >
                      <Trash2 size={13} />
                    </button>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </Card>
      ) : null}

      {isMentor ? (
        <Card>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif text-xl text-ink">Shared reports</h2>
            <Chip>{mentorReports.length}</Chip>
          </div>
          <div className="mt-2 space-y-1">
            {mentorReports.length === 0 ? (
              <p className="py-3 text-[12px] text-muted">
                No shared reports yet. They appear when a learner shares one.
              </p>
            ) : (
              mentorReports.map((item) => (
                <button
                  key={item.id}
                  onClick={() => navigate(`/report/${item.id}?mentor=1`)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2.5 text-left transition hover:bg-surface-2"
                >
                  <span>
                    <span className="block text-[12px] font-semibold text-ink">
                      Learner #{item.user_id}
                    </span>
                    <span className="metric text-[10px] text-soft">
                      {new Date(item.created_at.replace(" ", "T") + "Z").toLocaleString()}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="metric text-[13px] font-semibold text-primary">
                      {item.readiness_score ?? "—"}
                    </span>
                    <ArrowRight size={13} className="text-primary" />
                  </span>
                </button>
              ))
            )}
          </div>
        </Card>
      ) : null}

      {!isAdmin && !isMentor ? (
        <Card>
          <h2 className="font-serif text-xl text-ink">Ready to practise</h2>
          <p className="mt-1 text-[12px] font-semibold text-muted">
            Your report is private. Share it from the report page when you want a mentor to review it.
          </p>
          <button
            onClick={() => {
              if (onStartPractice) {
                onStartPractice();
              } else {
                window.location.assign("/?workspace=self");
              }
            }}
            className="btn-primary mt-3 px-4 py-2 text-[12px]"
          >
            Start practice <ArrowRight size={13} />
          </button>
        </Card>
      ) : null}

      {message ? (
        <p className="text-center text-[11px] font-semibold text-muted">{message}</p>
      ) : null}
    </div>
  );
}
