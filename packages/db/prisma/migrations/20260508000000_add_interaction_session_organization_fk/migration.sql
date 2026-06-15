-- Follow-up to 20260504000000: add the foreign key constraint on the
-- nullable organization_id column. The original migration only added the
-- column + index; without the FK, an org delete would leave dangling
-- organization_id values and silently break per-org cost rollups (which
-- join cost_events.organization_id → organizations.id).
--
-- ON DELETE SET NULL: keep the historical session row for cost-audit
-- reconstruction even if the owning org is removed. The cost_events
-- ledger references session_id directly, so losing the org link doesn't
-- lose the spend record.
--
-- Pre-launch this is a no-op on an empty column. Post-launch the same
-- migration shape applies — Postgres validates against existing rows on
-- ADD CONSTRAINT, so any orphan organization_id would fail loudly here.

ALTER TABLE "interaction_conversation_sessions"
    ADD CONSTRAINT "interaction_conversation_sessions_organization_id_fkey"
    FOREIGN KEY ("organization_id")
    REFERENCES "organizations"("id")
    ON DELETE SET NULL
    ON UPDATE CASCADE;
