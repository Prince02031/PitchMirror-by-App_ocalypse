# PitchMirror B2B Build Context

> Continuity file for the B2B/mentor/video build. Update after each slice.
> If the session ends, start a new session with this file first.

## Repository

`C:\applink\PitchMirror-by-App_ocalypse\pitchmirror-pro`

## Product decisions

- One app with two modes: individual and institution.
- Individual auth: existing AppLink phone OTP.
- Institution auth: Firebase Google + email link only; no phone sign-in.
- Individual reports: video stays local in IndexedDB.
- Org learner reports: private server video copy for assigned mentors after the learner shares.
- Mentor sees the full report: video, transcript, metrics, STAR, IELTS, tips.
- Mentor access is limited to assigned cohorts.
- Org admins see aggregates and seat usage, not learner reports or raw video.
- Mentor feedback primary location: report detail.
- B2C SMS mentor flow stays text-only.
- Org learners are entitled while they have an active learner membership (MVP).

## Build status

### Done

1. B2B schema:
   - orgs (plan, seats, billing fields)
   - org_members
   - org_invites (code, role, cohort, expiry, accepted_at)
   - org_cohorts
   - org_cohort_members
   - mentor_assignments
   - report_shares (cohort-scoped, revocable)
   - video_assets
   - mentor_views
2. Video storage:
   - `server/data/videos` or `VIDEO_DIR`
   - 150 MB limit, WebM/MP4 only
   - private authenticated stream with HTTP Range
   - deletes with report
   - automatic expiry after `VIDEO_RETENTION_DAYS` (default 90), checked at boot and daily
3. Server APIs:
   - Video: `POST/GET/DELETE /api/reports/:id/video`
   - Orgs: `POST /api/orgs`, `GET /api/orgs/mine`
   - Cohorts: `POST/GET /api/orgs/:id/cohorts`
   - People: `POST /api/orgs/:id/cohorts/:cohortId/learners`
   - People: `POST /api/orgs/:id/cohorts/:cohortId/mentors`
   - Members: `GET /api/orgs/:id/members`, `DELETE /api/orgs/:id/members/:userId`
   - Invites: `POST/GET /api/orgs/:id/invites`, `DELETE /api/orgs/:id/invites/:inviteId`
   - Invites: `POST /api/orgs/invites/accept`
   - Sharing: `POST/DELETE /api/reports/:id/share`
   - Mentor: `GET /api/org/mentor/reports`
   - Mentor: `POST /api/org/mentor/reports/:id/feedback`
   - Admin: `GET /api/orgs/:id/overview`
   - Admin: `GET/PATCH /api/orgs/:id/billing`
   - Cohort detail: `GET /api/orgs/:id/cohorts/:cohortId/detail`
4. Authorization:
   - owner or assigned mentor can read a report and its video
   - mentor must be assigned to the report's cohort and share must be active
   - org admin is denied raw report/video access
   - role checks on every org mutation
   - seat limit enforced on add/accept
   - last admin cannot be removed
5. Client:
   - Landing workspace chooser: For myself / For institution, one panel at a time
   - app nav hidden on chooser, institution sign-in and institution workspace
   - `/org` minimal, chromeless institution workspace
   - one hidden default cohort per institution; no cohort UI
   - one sign-in card: Google or email link
   - signed in without an org: join with code or create institution
   - admin: gradient hero, stat tiles, People list, invite learner/mentor,
     one-use link/code with copy buttons
   - mentor: shared reports list
   - learner: private-by-default card and practice button that opens the arena chooser
   - report share/revoke with no cohort picker
   - video upload after share
   - institution mentor feedback shown on the report only
   - shared video labelled server copy, not zero-cloud
   - Progress SMS tips card removed; inbound `PM FEEDBACK` rows are still stored server-side
   - plan, seats, cohort detail and member-by-phone UI are hidden but APIs remain
6. Firebase auth path:
   - client: `src/lib/firebase.ts`, lazy-loaded SDK
   - server: `POST /api/auth/firebase`, RS256 ID-token verification with Google certs
   - server: `GET /api/auth/me` for the minimal signed-in state
   - user row keyed by `firebase_uid`, email shown in member lists
   - verified email required; Google and email-link tokens accepted
   - email-link tokens report `sign_in_provider: "password"`, so that provider is allowed too
   - activated with the `applink-8c3e2` project config
   - full email-link flow tested with a disposable inbox: token verified, user row created,
     session cookie set, org created, test rows removed afterwards
6. Verified with live server calls:
   - owner video upload/stream/delete
   - org/cohort creation, learners, mentors
   - invite creation and acceptance
   - learner share, mentor queue, full report, video stream
   - mentor note save and learner-side display
   - mentor view dedupe (two streams, one view)
   - share revoke removes mentor report and video access
   - report delete removes shares, views, feedback, video row and file
   - seat limit blocks adds
   - learner denied admin endpoints
   - Firebase route returns `E1309` when unconfigured; staff buttons stay hidden
   - minimal org flow: create org auto-creates one default cohort, invite without a cohort
     assigns it, share without a cohort uses it, assigned mentor sees the report
   - minimal UI checked for admin, mentor and learner states
   - client build and server typecheck pass

## Remaining slices

1. Firebase institution auth is active. Email-link flow is fully tested. Google popup opens;
   complete one interactive Google sign-in with a real account to confirm the last mile.
2. R2/S3 storage adapter. Blocked on bucket credentials. Disk is the MVP.
3. Automated integration tests. Current evidence is scripted e2e against a running server.
4. Automatic invite delivery. Invite links/codes are copy-only today; Firebase email-link
   sign-in is separate.
5. Automated invoicing. Seat plan and billing email are stored, invoice is manual.
6. Optional: bring back the Progress SMS tips card. Inbound `PM FEEDBACK` data is still stored.

## Important files

Server:
- `src/db/index.ts`
- `src/config.ts`
- `src/orgAccess.ts`
- `src/routes/orgs.ts`
- `src/routes/video.ts`
- `src/routes/sessions.ts`
- `src/routes/sms.ts`

Client:
- `src/App.tsx`
- `src/screens/Landing.tsx`
- `src/screens/OrgScreen.tsx`
- `src/screens/Report.tsx`
- `src/screens/Practice.tsx`
- `src/lib/api.ts`
- `src/lib/types.ts`

Docs:
- `docs/B2B_BUILD_CONTEXT.md`
- `README.md`

## Privacy and security rules

- Never expose `server/data/videos` through static hosting.
- Never return another learner's report to an org admin.
- Mentor access requires an active cohort assignment and an active share.
- Revoking a share immediately blocks report and video access.
- Video retention is capped by `VIDEO_RETENTION_DAYS`.
- Do not claim "video never leaves device" for org-shared reports.
- Individual mode keeps local video and AppLink billing.

## Firebase notes

- `/api/auth/me` uses the strict `withSession` middleware: no demo fallback in any mode. The
  institution page therefore shows sign-in until a real session cookie exists.
- Email-link tokens report `sign_in_provider: "password"`. The server allows that provider
  alongside `google.com`; the verified email check still applies.
- The Firebase console had **Email password** ON during testing. Turn it OFF for strict
  passwordless auth, but keep **Email link (passwordless sign-in)** ON.
- A disposable test user `pmqamxaka9yb@euploading.com` remains in Firebase Authentication.
  Delete it from Authentication → Users when convenient.
- Email-link E2E passed: send, open, token verify, session cookie, org creation.
- Google popup opens; complete one interactive sign-in to confirm the last mile.

## Environment

```text
VIDEO_DIR=optional absolute path
VIDEO_RETENTION_DAYS=90
```

## Verification

```bash
cd pitchmirror-pro/server
npm run typecheck

cd ../client
npm run build
```
