-- Add per-org IDD flag to OrganizationMember and capture it at invite time
-- on UserInvite. Only meaningful for STUDENT-role rows. Surfaced in the JWT
-- so downstream views can branch on it without a DB hit; mutating the column
-- on a member triggers a session revoke (handled in app code) so the next
-- request re-signs the JWT.

ALTER TABLE "organization_members"
    ADD COLUMN "is_idd" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "user_invites"
    ADD COLUMN "is_idd" BOOLEAN NOT NULL DEFAULT false;

-- New audit event for IDD flag mutations on a STUDENT membership.
ALTER TYPE "SsoAuditEvent" ADD VALUE 'MEMBER_IDD_CHANGED';
