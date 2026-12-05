import { db } from "./db/index.js";

export type OrgRole = "org_admin" | "org_mentor" | "org_learner";

export interface OrgMembership {
  org_id: string;
  role: OrgRole;
  status: string;
  name: string;
}

export function membershipsForUser(userId: number): OrgMembership[] {
  return db
    .prepare(
      `SELECT m.org_id, m.role, m.status, o.name
       FROM org_members m JOIN orgs o ON o.id = m.org_id
       WHERE m.user_id = ? AND m.status = 'active'
       ORDER BY m.created_at ASC`,
    )
    .all(userId) as OrgMembership[];
}

export function membershipForOrg(userId: number, orgId: string): OrgMembership | undefined {
  return db
    .prepare(
      `SELECT m.org_id, m.role, m.status, o.name
       FROM org_members m JOIN orgs o ON o.id = m.org_id
       WHERE m.user_id = ? AND m.org_id = ? AND m.status = 'active'`,
    )
    .get(userId, orgId) as OrgMembership | undefined;
}

export function isOrgAdmin(userId: number, orgId: string): boolean {
  return membershipForOrg(userId, orgId)?.role === "org_admin";
}

export function isOrgMentor(userId: number, orgId: string): boolean {
  return membershipForOrg(userId, orgId)?.role === "org_mentor";
}

export function reportBelongsTo(reportId: string, userId: number): boolean {
  return Boolean(
    db.prepare("SELECT 1 FROM reports WHERE id = ? AND user_id = ?").get(reportId, userId),
  );
}

export function mentorCanViewReport(mentorId: number, reportId: string): boolean {
  return Boolean(
    db
      .prepare(
        `SELECT 1
         FROM report_shares rs
         JOIN mentor_assignments ma ON ma.cohort_id = rs.cohort_id
         WHERE rs.report_id = ?
           AND ma.mentor_user_id = ?
           AND rs.revoked_at IS NULL`,
      )
      .get(reportId, mentorId),
  );
}

export function canViewReport(userId: number, reportId: string): boolean {
  return reportBelongsTo(reportId, userId) || mentorCanViewReport(userId, reportId);
}

export function hasOrgLearnerAccess(userId: number): boolean {
  return Boolean(
    db
      .prepare(
        "SELECT 1 FROM org_members WHERE user_id = ? AND role = 'org_learner' AND status = 'active'",
      )
      .get(userId),
  );
}
