import { Router } from "express";
import { withUser, type AuthedRequest } from "../auth.js";
import {
  db,
  ensureUser,
  randomId,
  type ReportRow,
} from "../db/index.js";
import {
  isOrgAdmin,
  isOrgMentor,
  membershipsForUser,
  mentorCanViewReport,
} from "../orgAccess.js";

export const orgRouter = Router();

const TEL = /^tel:8801[3-9]\d{8}$/;

function maskPhone(value: string): string {
  return value.replace(/^tel:(8801\d{2})\d{3}(\d{3})$/, "tel:$1***$2");
}

function seatUsage(orgId: string): { plan: string; seats: number; used: number } {
  const row = db
    .prepare(
      `SELECT o.plan, o.seats,
              (SELECT COUNT(*) FROM org_members m
               WHERE m.org_id = o.id AND m.status = 'active') AS used
       FROM orgs o WHERE o.id = ?`,
    )
    .get(orgId) as { plan: string; seats: number; used: number } | undefined;
  return row ?? { plan: "pilot", seats: 0, used: 0 };
}

function orgHasSeat(orgId: string, userId: number): boolean {
  const existing = db
    .prepare("SELECT 1 FROM org_members WHERE org_id = ? AND user_id = ? AND status = 'active'")
    .get(orgId, userId);
  if (existing) return true;
  const usage = seatUsage(orgId);
  return usage.used < usage.seats;
}

function defaultCohortFor(orgId: string, userId: number): string {
  const existing = db
    .prepare("SELECT id FROM org_cohorts WHERE org_id = ? ORDER BY created_at ASC LIMIT 1")
    .get(orgId) as { id: string } | undefined;
  if (existing) return existing.id;
  const id = randomId("cohort-");
  db.prepare(
    `INSERT INTO org_cohorts (id, org_id, name, track, created_by)
     VALUES (?, ?, 'Main cohort', 'job', ?)`,
  ).run(id, orgId, userId);
  return id;
}

orgRouter.post("/orgs", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const name = String(req.body?.name ?? "").trim();
  const type = String(req.body?.type ?? "institution").trim();
  const contactEmail = String(req.body?.contactEmail ?? "").trim() || null;
  if (name.length < 2 || name.length > 120) {
    res.json({ statusCode: "E1312", statusDetail: "Organization name must be 2-120 characters." });
    return;
  }
  const id = randomId("org-");
  db.prepare(
    "INSERT INTO orgs (id, name, type, contact_email, created_by) VALUES (?, ?, ?, ?, ?)",
  ).run(id, name, type, contactEmail, user.id);
  db.prepare(
    "INSERT INTO org_members (org_id, user_id, role, status) VALUES (?, ?, 'org_admin', 'active')",
  ).run(id, user.id);
  const cohortId = defaultCohortFor(id, user.id);
  res.json({
    statusCode: "S1000",
    org: { id, name, type, contactEmail, role: "org_admin", cohortId },
  });
});

orgRouter.get("/orgs/mine", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  res.json({ statusCode: "S1000", memberships: membershipsForUser(user.id) });
});

const INVITE_ROLES = ["org_admin", "org_mentor", "org_learner"] as const;
type InviteRole = (typeof INVITE_ROLES)[number];

orgRouter.post("/orgs/:id/invites", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const orgId = String(req.params.id);
  if (!isOrgAdmin(user.id, orgId)) {
    res.status(403).json({ statusCode: "E1314", statusDetail: "Organization admin access required." });
    return;
  }
  const role = String(req.body?.role ?? "") as InviteRole;
  if (!INVITE_ROLES.includes(role)) {
    res.json({ statusCode: "E1312", statusDetail: "Role must be org_admin, org_mentor or org_learner." });
    return;
  }
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    res.json({ statusCode: "E1312", statusDetail: "Enter a valid email address." });
    return;
  }
  let cohortId = String(req.body?.cohortId ?? "").trim() || null;
  if (cohortId) {
    const cohort = db
      .prepare("SELECT id FROM org_cohorts WHERE id = ? AND org_id = ?")
      .get(cohortId, orgId);
    if (!cohort) {
      res.status(404).json({ statusCode: "E1315", statusDetail: "Cohort not found." });
      return;
    }
  } else if (role !== "org_admin") {
    cohortId = defaultCohortFor(orgId, user.id);
  }
  const id = randomId("inv-");
  const code = randomId("").replace(/-/g, "").slice(0, 10).toUpperCase();
  const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(
    `INSERT INTO org_invites (id, org_id, email, role, code, cohort_id, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, orgId, email, role, code, cohortId, expiresAt);
  res.json({
    statusCode: "S1000",
    invite: { id, code, role, email, cohortId, expiresAt },
  });
});

orgRouter.get("/orgs/:id/invites", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const orgId = String(req.params.id);
  if (!isOrgAdmin(user.id, orgId)) {
    res.status(403).json({ statusCode: "E1314", statusDetail: "Organization admin access required." });
    return;
  }
  const invites = db
    .prepare(
      `SELECT id, email, role, code, cohort_id, expires_at, accepted_at, created_at
       FROM org_invites WHERE org_id = ? ORDER BY created_at DESC LIMIT 50`,
    )
    .all(orgId);
  res.json({ statusCode: "S1000", invites });
});

orgRouter.delete("/orgs/:id/invites/:inviteId", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const orgId = String(req.params.id);
  if (!isOrgAdmin(user.id, orgId)) {
    res.status(403).json({ statusCode: "E1314", statusDetail: "Organization admin access required." });
    return;
  }
  db.prepare("DELETE FROM org_invites WHERE id = ? AND org_id = ?").run(
    String(req.params.inviteId),
    orgId,
  );
  res.json({ statusCode: "S1000", statusDetail: "Invite revoked." });
});

orgRouter.post("/orgs/invites/accept", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const code = String(req.body?.code ?? "").trim().toUpperCase();
  const invite = db
    .prepare(
      `SELECT i.*, o.name AS org_name FROM org_invites i JOIN orgs o ON o.id = i.org_id
       WHERE i.code = ?`,
    )
    .get(code) as
    | {
        id: string;
        org_id: string;
        org_name: string;
        role: InviteRole;
        cohort_id: string | null;
        expires_at: string | null;
        accepted_at: string | null;
      }
    | undefined;
  if (!invite || invite.accepted_at) {
    res.json({ statusCode: "E1315", statusDetail: "Invite is invalid or already used." });
    return;
  }
  if (invite.expires_at && new Date(invite.expires_at).getTime() < Date.now()) {
    res.json({ statusCode: "E1315", statusDetail: "Invite has expired." });
    return;
  }
  if (!orgHasSeat(invite.org_id, user.id)) {
    res.json({ statusCode: "E1312", statusDetail: "Seat limit reached. Ask the admin to add seats." });
    return;
  }
  db.prepare(
    `INSERT INTO org_members (org_id, user_id, role, status)
     VALUES (?, ?, ?, 'active')
     ON CONFLICT(org_id, user_id) DO UPDATE SET status = 'active'`,
  ).run(invite.org_id, user.id, invite.role);
  if (invite.cohort_id && invite.role === "org_learner") {
    db.prepare(
      "INSERT OR IGNORE INTO org_cohort_members (cohort_id, user_id) VALUES (?, ?)",
    ).run(invite.cohort_id, user.id);
  }
  if (invite.cohort_id && invite.role === "org_mentor") {
    db.prepare(
      "INSERT OR IGNORE INTO mentor_assignments (mentor_user_id, cohort_id) VALUES (?, ?)",
    ).run(user.id, invite.cohort_id);
  }
  db.prepare("UPDATE org_invites SET accepted_at = datetime('now') WHERE id = ?").run(invite.id);
  const membership = membershipsForUser(user.id).find((item) => item.org_id === invite.org_id);
  res.json({
    statusCode: "S1000",
    org: { id: invite.org_id, name: invite.org_name, role: membership?.role ?? invite.role },
  });
});

orgRouter.get("/orgs/:id/members", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const orgId = String(req.params.id);
  if (!isOrgAdmin(user.id, orgId)) {
    res.status(403).json({ statusCode: "E1314", statusDetail: "Organization admin access required." });
    return;
  }
  const members = db
    .prepare(
      `SELECT m.user_id, m.role, m.status, m.created_at, u.msisdn, u.email
       FROM org_members m JOIN users u ON u.id = m.user_id
       WHERE m.org_id = ? ORDER BY m.role ASC, m.created_at ASC`,
    )
    .all(orgId) as Array<{
    user_id: number;
    role: string;
    status: string;
    created_at: string;
    msisdn: string;
    email: string | null;
  }>;
  res.json({
    statusCode: "S1000",
    members: members.map((member) => ({
      ...member,
      msisdn: maskPhone(member.msisdn),
      display: member.email ?? maskPhone(member.msisdn),
      self: member.user_id === user.id,
    })),
  });
});

orgRouter.delete("/orgs/:id/members/:userId", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const orgId = String(req.params.id);
  if (!isOrgAdmin(user.id, orgId)) {
    res.status(403).json({ statusCode: "E1314", statusDetail: "Organization admin access required." });
    return;
  }
  const targetId = Number.parseInt(String(req.params.userId), 10);
  if (!Number.isFinite(targetId) || targetId === user.id) {
    res.json({ statusCode: "E1312", statusDetail: "You cannot remove your own admin seat." });
    return;
  }
  const target = db
    .prepare("SELECT role, status FROM org_members WHERE org_id = ? AND user_id = ?")
    .get(orgId, targetId) as { role: string; status: string } | undefined;
  if (!target || target.status !== "active") {
    res.status(404).json({ statusCode: "E1315", statusDetail: "Member not found." });
    return;
  }
  if (target.role === "org_admin") {
    const admins = db
      .prepare(
        "SELECT COUNT(*) AS n FROM org_members WHERE org_id = ? AND role = 'org_admin' AND status = 'active'",
      )
      .get(orgId) as { n: number };
    if (admins.n <= 1) {
      res.json({ statusCode: "E1312", statusDetail: "The last admin cannot be removed." });
      return;
    }
  }
  db.prepare(
    "DELETE FROM org_cohort_members WHERE user_id = ? AND cohort_id IN (SELECT id FROM org_cohorts WHERE org_id = ?)",
  ).run(targetId, orgId);
  db.prepare(
    "DELETE FROM mentor_assignments WHERE mentor_user_id = ? AND cohort_id IN (SELECT id FROM org_cohorts WHERE org_id = ?)",
  ).run(targetId, orgId);
  db.prepare(
    "UPDATE report_shares SET revoked_at = datetime('now') WHERE learner_id = ? AND org_id = ? AND revoked_at IS NULL",
  ).run(targetId, orgId);
  db.prepare("UPDATE org_members SET status = 'disabled' WHERE org_id = ? AND user_id = ?").run(
    orgId,
    targetId,
  );
  res.json({ statusCode: "S1000", statusDetail: "Member removed." });
});

orgRouter.get("/orgs/:id/cohorts/:cohortId/detail", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const orgId = String(req.params.id);
  const cohortId = String(req.params.cohortId);
  const admin = isOrgAdmin(user.id, orgId);
  const assignedMentor = Boolean(
    db
      .prepare(
        `SELECT 1 FROM org_cohorts c
         JOIN mentor_assignments ma ON ma.cohort_id = c.id
         WHERE c.id = ? AND c.org_id = ? AND ma.mentor_user_id = ?`,
      )
      .get(cohortId, orgId, user.id),
  );
  if (!admin && !assignedMentor) {
    res.status(403).json({ statusCode: "E1314", statusDetail: "Cohort access required." });
    return;
  }
  const cohort = db
    .prepare("SELECT * FROM org_cohorts WHERE id = ? AND org_id = ?")
    .get(cohortId, orgId) as Record<string, unknown> | undefined;
  if (!cohort) {
    res.status(404).json({ statusCode: "E1315", statusDetail: "Cohort not found." });
    return;
  }
  const learners = db
    .prepare(
      `SELECT u.id, u.msisdn, u.email,
              (SELECT COUNT(*) FROM report_shares rs
               WHERE rs.learner_id = u.id AND rs.cohort_id = ? AND rs.revoked_at IS NULL) AS shared_reports,
              (SELECT MAX(r.created_at) FROM reports r WHERE r.user_id = u.id) AS last_report_at,
              (SELECT r.readiness_score FROM reports r WHERE r.user_id = u.id
               ORDER BY r.created_at DESC LIMIT 1) AS last_readiness,
              (SELECT COUNT(*) FROM mentor_views mv
               JOIN reports r2 ON r2.id = mv.report_id
               WHERE r2.user_id = u.id) AS mentor_views
       FROM org_cohort_members cm JOIN users u ON u.id = cm.user_id
       WHERE cm.cohort_id = ? ORDER BY u.id ASC`,
    )
    .all(cohortId, cohortId) as Array<{
    id: number;
    msisdn: string;
    email: string | null;
    shared_reports: number;
    last_report_at: string | null;
    last_readiness: number | null;
    mentor_views: number;
  }>;
  const mentors = db
    .prepare(
      `SELECT u.id, u.msisdn, u.email FROM mentor_assignments ma JOIN users u ON u.id = ma.mentor_user_id
       WHERE ma.cohort_id = ? ORDER BY u.id ASC`,
    )
    .all(cohortId) as Array<{ id: number; msisdn: string; email: string | null }>;
  const stats = db
    .prepare(
      `SELECT COUNT(*) AS shared_reports, AVG(r.readiness_score) AS average_readiness
       FROM report_shares rs JOIN reports r ON r.id = rs.report_id
       WHERE rs.cohort_id = ? AND rs.revoked_at IS NULL`,
    )
    .get(cohortId) as { shared_reports: number; average_readiness: number | null };
  res.json({
    statusCode: "S1000",
    cohort,
    learners: learners.map((learner) => ({
      ...learner,
      msisdn: maskPhone(learner.msisdn),
      display: learner.email ?? maskPhone(learner.msisdn),
    })),
    mentors: mentors.map((mentor) => ({
      ...mentor,
      msisdn: maskPhone(mentor.msisdn),
      display: mentor.email ?? maskPhone(mentor.msisdn),
    })),
    stats: {
      sharedReports: stats.shared_reports,
      averageReadiness:
        stats.average_readiness === null ? null : Math.round(stats.average_readiness),
    },
  });
});


orgRouter.post("/orgs/:id/cohorts", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const orgId = String(req.params.id);
  if (!isOrgAdmin(user.id, orgId)) {
    res.status(403).json({ statusCode: "E1314", statusDetail: "Organization admin access required." });
    return;
  }
  const name = String(req.body?.name ?? "").trim();
  const track = String(req.body?.track ?? "job");
  if (name.length < 2 || name.length > 120 || !["job", "ielts"].includes(track)) {
    res.json({ statusCode: "E1312", statusDetail: "Valid cohort name and track are required." });
    return;
  }
  const id = randomId("cohort-");
  db.prepare(
    `INSERT INTO org_cohorts (id, org_id, name, track, prompt, deadline, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    orgId,
    name,
    track,
    String(req.body?.prompt ?? "").slice(0, 2000) || null,
    String(req.body?.deadline ?? "").slice(0, 50) || null,
    user.id,
  );
  res.json({ statusCode: "S1000", cohort: { id, orgId, name, track } });
});

orgRouter.get("/orgs/:id/cohorts", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const orgId = String(req.params.id);
  const admin = isOrgAdmin(user.id, orgId);
  const mentor = isOrgMentor(user.id, orgId);
  const membership = membershipsForUser(user.id).find((item) => item.org_id === orgId);
  const learner = membership?.role === "org_learner";
  if (!admin && !mentor && !learner) {
    res.status(403).json({ statusCode: "E1314", statusDetail: "Organization access required." });
    return;
  }
  const rows = learner
    ? db
        .prepare(
          `SELECT c.* FROM org_cohorts c
           JOIN org_cohort_members cm ON cm.cohort_id = c.id
           WHERE c.org_id = ? AND cm.user_id = ?
           ORDER BY c.created_at DESC`,
        )
        .all(orgId, user.id)
    : admin
      ? db.prepare("SELECT * FROM org_cohorts WHERE org_id = ? ORDER BY created_at DESC").all(orgId)
      : db
          .prepare(
            `SELECT c.* FROM org_cohorts c
             JOIN mentor_assignments ma ON ma.cohort_id = c.id
             WHERE c.org_id = ? AND ma.mentor_user_id = ?
             ORDER BY c.created_at DESC`,
          )
          .all(orgId, user.id);
  res.json({ statusCode: "S1000", cohorts: rows });
});

orgRouter.post("/orgs/:id/cohorts/:cohortId/learners", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const orgId = String(req.params.id);
  const cohortId = String(req.params.cohortId);
  if (!isOrgAdmin(user.id, orgId)) {
    res.status(403).json({ statusCode: "E1314", statusDetail: "Organization admin access required." });
    return;
  }
  const msisdn = String(req.body?.msisdn ?? "");
  if (!TEL.test(msisdn)) {
    res.json({ statusCode: "E1325", statusDetail: "Use a Banglalink tel: MSISDN." });
    return;
  }
  const cohort = db
    .prepare("SELECT id FROM org_cohorts WHERE id = ? AND org_id = ?")
    .get(cohortId, orgId);
  if (!cohort) {
    res.status(404).json({ statusCode: "E1315", statusDetail: "Cohort not found." });
    return;
  }
  const learner = ensureUser(msisdn);
  if (!orgHasSeat(orgId, learner.id)) {
    res.json({ statusCode: "E1312", statusDetail: "Seat limit reached. Add seats first." });
    return;
  }
  db.prepare(
    `INSERT INTO org_members (org_id, user_id, role, status)
     VALUES (?, ?, 'org_learner', 'active')
     ON CONFLICT(org_id, user_id) DO UPDATE SET role = 'org_learner', status = 'active'`,
  ).run(orgId, learner.id);
  db.prepare(
    "INSERT OR IGNORE INTO org_cohort_members (cohort_id, user_id) VALUES (?, ?)",
  ).run(cohortId, learner.id);
  res.json({
    statusCode: "S1000",
    learner: { id: learner.id, msisdn: maskPhone(learner.msisdn), cohortId },
  });
});

orgRouter.post("/orgs/:id/cohorts/:cohortId/mentors", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const orgId = String(req.params.id);
  const cohortId = String(req.params.cohortId);
  if (!isOrgAdmin(user.id, orgId)) {
    res.status(403).json({ statusCode: "E1314", statusDetail: "Organization admin access required." });
    return;
  }
  const msisdn = String(req.body?.msisdn ?? "");
  if (!TEL.test(msisdn)) {
    res.json({ statusCode: "E1325", statusDetail: "Use a Banglalink tel: MSISDN." });
    return;
  }
  const cohort = db
    .prepare("SELECT id FROM org_cohorts WHERE id = ? AND org_id = ?")
    .get(cohortId, orgId);
  if (!cohort) {
    res.status(404).json({ statusCode: "E1315", statusDetail: "Cohort not found." });
    return;
  }
  const mentor = ensureUser(msisdn);
  if (!orgHasSeat(orgId, mentor.id)) {
    res.json({ statusCode: "E1312", statusDetail: "Seat limit reached. Add seats first." });
    return;
  }
  db.prepare(
    `INSERT INTO org_members (org_id, user_id, role, status)
     VALUES (?, ?, 'org_mentor', 'active')
     ON CONFLICT(org_id, user_id) DO UPDATE SET role = 'org_mentor', status = 'active'`,
  ).run(orgId, mentor.id);
  db.prepare(
    "INSERT OR IGNORE INTO mentor_assignments (mentor_user_id, cohort_id) VALUES (?, ?)",
  ).run(mentor.id, cohortId);
  res.json({
    statusCode: "S1000",
    mentor: { id: mentor.id, msisdn: maskPhone(mentor.msisdn), cohortId },
  });
});

orgRouter.post("/reports/:id/share", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const reportId = String(req.params.id);
  const report = db
    .prepare("SELECT * FROM reports WHERE id = ?")
    .get(reportId) as ReportRow | undefined;
  if (!report || report.user_id !== user.id) {
    res.status(404).json({ statusCode: "E1315", statusDetail: "Report not found." });
    return;
  }
  const membership = membershipsForUser(user.id).find((item) => item.role === "org_learner");
  if (!membership) {
    res.json({ statusCode: "E1314", statusDetail: "No learner organization membership." });
    return;
  }
  const requestedCohort = String(req.body?.cohortId ?? "");
  const cohort = db
    .prepare(
      `SELECT c.id FROM org_cohorts c
       JOIN org_cohort_members cm ON cm.cohort_id = c.id AND cm.user_id = ?
       WHERE c.org_id = ? AND (? = '' OR c.id = ?)
       ORDER BY c.created_at DESC LIMIT 1`,
    )
    .get(user.id, membership.org_id, requestedCohort, requestedCohort) as
    | { id: string }
    | undefined;
  if (!cohort) {
    res.status(400).json({ statusCode: "E1312", statusDetail: "No cohort assignment found." });
    return;
  }
  db.prepare(
    `INSERT INTO report_shares (report_id, org_id, cohort_id, learner_id, shared_at, revoked_at)
     VALUES (?, ?, ?, ?, datetime('now'), NULL)
     ON CONFLICT(report_id) DO UPDATE SET
       org_id = excluded.org_id,
       cohort_id = excluded.cohort_id,
       learner_id = excluded.learner_id,
       shared_at = datetime('now'),
       revoked_at = NULL`,
  ).run(reportId, membership.org_id, cohort.id, user.id);
  res.json({ statusCode: "S1000", share: { reportId, orgId: membership.org_id, cohortId: cohort.id } });
});

orgRouter.delete("/reports/:id/share", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const reportId = String(req.params.id);
  const report = db
    .prepare("SELECT * FROM reports WHERE id = ? AND user_id = ?")
    .get(reportId, user.id);
  if (!report) {
    res.status(404).json({ statusCode: "E1315", statusDetail: "Report not found." });
    return;
  }
  db.prepare(
    "UPDATE report_shares SET revoked_at = datetime('now') WHERE report_id = ? AND learner_id = ?",
  ).run(reportId, user.id);
  res.json({ statusCode: "S1000", statusDetail: "Report sharing revoked." });
});

orgRouter.get("/org/mentor/reports", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const rows = db
    .prepare(
      `SELECT r.id, r.user_id, r.readiness_score, r.created_at,
              rs.cohort_id, c.name AS cohort_name
       FROM report_shares rs
       JOIN mentor_assignments ma ON ma.cohort_id = rs.cohort_id AND ma.mentor_user_id = ?
       JOIN reports r ON r.id = rs.report_id
       JOIN org_cohorts c ON c.id = rs.cohort_id
       WHERE rs.revoked_at IS NULL
       ORDER BY r.created_at DESC LIMIT 100`,
    )
    .all(user.id);
  res.json({ statusCode: "S1000", reports: rows });
});

orgRouter.post("/org/mentor/reports/:id/feedback", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const reportId = String(req.params.id);
  if (!mentorCanViewReport(user.id, reportId)) {
    res.status(403).json({ statusCode: "E1314", statusDetail: "Mentor assignment required." });
    return;
  }
  const text = String(req.body?.text ?? "").trim().slice(0, 500);
  if (!text) {
    res.json({ statusCode: "E1312", statusDetail: "Feedback text is required." });
    return;
  }
  const questionId = String(req.body?.questionId ?? "").trim() || null;
  db.prepare(
    `INSERT INTO mentor_feedback (report_id, sender_msisdn, tip_text, author_user_id, question_id, channel)
     VALUES (?, ?, ?, ?, ?, 'web')`,
  ).run(reportId, user.msisdn, text, user.id, questionId);
  res.json({ statusCode: "S1000", statusDetail: "Feedback saved." });
});

orgRouter.get("/orgs/:id/overview", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const orgId = String(req.params.id);
  if (!isOrgAdmin(user.id, orgId)) {
    res.status(403).json({ statusCode: "E1314", statusDetail: "Organization admin access required." });
    return;
  }
  const members = db
    .prepare(
      "SELECT role, COUNT(*) AS n FROM org_members WHERE org_id = ? AND status = 'active' GROUP BY role",
    )
    .all(orgId) as Array<{ role: string; n: number }>;
  const reports = db
    .prepare(
      `SELECT COUNT(*) AS n, AVG(r.readiness_score) AS readiness
       FROM report_shares rs JOIN reports r ON r.id = rs.report_id
       WHERE rs.org_id = ? AND rs.revoked_at IS NULL`,
    )
    .get(orgId) as { n: number; readiness: number | null };
  res.json({
    statusCode: "S1000",
    overview: {
      members,
      sharedReports: reports.n,
      averageReadiness: reports.readiness ? Math.round(reports.readiness) : null,
    },
  });
});

orgRouter.get("/orgs/:id/billing", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const orgId = String(req.params.id);
  if (!isOrgAdmin(user.id, orgId)) {
    res.status(403).json({ statusCode: "E1314", statusDetail: "Organization admin access required." });
    return;
  }
  const org = db
    .prepare(
      "SELECT plan, seats, billing_email, renewal_date FROM orgs WHERE id = ?",
    )
    .get(orgId) as
    | { plan: string; seats: number; billing_email: string | null; renewal_date: string | null }
    | undefined;
  if (!org) {
    res.status(404).json({ statusCode: "E1315", statusDetail: "Organization not found." });
    return;
  }
  const usage = seatUsage(orgId);
  res.json({
    statusCode: "S1000",
    billing: {
      plan: org.plan,
      seats: org.seats,
      used: usage.used,
      billingEmail: org.billing_email,
      renewalDate: org.renewal_date,
    },
  });
});

orgRouter.patch("/orgs/:id/billing", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const orgId = String(req.params.id);
  if (!isOrgAdmin(user.id, orgId)) {
    res.status(403).json({ statusCode: "E1314", statusDetail: "Organization admin access required." });
    return;
  }
  const current = db
    .prepare(
      "SELECT plan, seats, billing_email, renewal_date FROM orgs WHERE id = ?",
    )
    .get(orgId) as
    | { plan: string; seats: number; billing_email: string | null; renewal_date: string | null }
    | undefined;
  if (!current) {
    res.status(404).json({ statusCode: "E1315", statusDetail: "Organization not found." });
    return;
  }
  const plan = req.body?.plan === undefined ? current.plan : String(req.body.plan);
  const seats =
    req.body?.seats === undefined ? current.seats : Number.parseInt(String(req.body.seats), 10);
  const billingEmail =
    req.body?.billingEmail === undefined
      ? current.billing_email
      : String(req.body.billingEmail).trim().toLowerCase() || null;
  const renewalDate =
    req.body?.renewalDate === undefined
      ? current.renewal_date
      : String(req.body.renewalDate).trim().slice(0, 40) || null;
  if (!["pilot", "department", "campus"].includes(plan)) {
    res.json({ statusCode: "E1312", statusDetail: "Plan must be pilot, department or campus." });
    return;
  }
  if (!Number.isFinite(seats) || seats < 1 || seats > 10000) {
    res.json({ statusCode: "E1312", statusDetail: "Seats must be between 1 and 10000." });
    return;
  }
  if (billingEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(billingEmail)) {
    res.json({ statusCode: "E1312", statusDetail: "Enter a valid billing email address." });
    return;
  }
  db.prepare(
    "UPDATE orgs SET plan = ?, seats = ?, billing_email = ?, renewal_date = ? WHERE id = ?",
  ).run(plan, seats, billingEmail, renewalDate, orgId);
  const usage = seatUsage(orgId);
  res.json({
    statusCode: "S1000",
    billing: {
      plan,
      seats,
      used: usage.used,
      billingEmail,
      renewalDate,
    },
  });
});
