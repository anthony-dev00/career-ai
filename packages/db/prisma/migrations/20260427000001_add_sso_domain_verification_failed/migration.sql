-- Phase 7 deviation: introduce SSO_DOMAIN_VERIFICATION_FAILED so the
-- domain verify-failure path emits a discrete audit event (instead of
-- being captured only by the structured log).
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'SSO_DOMAIN_VERIFICATION_FAILED';
