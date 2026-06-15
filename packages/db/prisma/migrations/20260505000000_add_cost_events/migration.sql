-- CostEvent ledger: monthly-partitioned Postgres table for vendor-agnostic
-- per-third-party-call cost tracking. Companion to OTel metrics (short
-- retention) — Postgres holds forever for finance / MRR / audit.
--
-- Why declarative partitioning: index sizes stay manageable, drop-old-month
-- is a single DETACH instead of a multi-hour DELETE, queries with
-- occurred_at filters get partition pruning automatically.
--
-- PK is composite (id, occurred_at) because Postgres requires the
-- partition key in every unique/primary constraint. id alone is still
-- unique in practice (cuid collisions would require ~10^17 events).

CREATE TABLE "cost_events" (
    "id"                    TEXT          NOT NULL,
    "occurred_at"           TIMESTAMPTZ(3) NOT NULL,
    "organization_id"       TEXT,
    "user_id"               TEXT,
    "service_type"          TEXT          NOT NULL,
    "provider"              TEXT          NOT NULL,
    "model"                 TEXT,
    "source_module"         TEXT          NOT NULL,
    "source_type"           TEXT,
    "source_id"             TEXT,
    "unit_primary_type"     TEXT          NOT NULL,
    "unit_primary_count"    DECIMAL(20,6) NOT NULL,
    "unit_secondary_type"   TEXT,
    "unit_secondary_count"  DECIMAL(20,6),
    "request_count"         INTEGER       NOT NULL DEFAULT 1,
    "usd_amount"            DECIMAL(18,8) NOT NULL,
    "pricing_version"       TEXT          NOT NULL,
    "region"                TEXT,
    "environment"           TEXT,
    "metadata"              JSONB,
    "created_at"            TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cost_events_pkey" PRIMARY KEY ("id", "occurred_at")
) PARTITION BY RANGE ("occurred_at");

-- Indexes are declared on the partitioned parent; Postgres mirrors them
-- onto every child partition (and any future partition created via
-- CREATE TABLE ... PARTITION OF).
CREATE INDEX "cost_events_organization_id_occurred_at_idx"
    ON "cost_events" ("organization_id", "occurred_at");
CREATE INDEX "cost_events_user_id_occurred_at_idx"
    ON "cost_events" ("user_id", "occurred_at");
CREATE INDEX "cost_events_provider_occurred_at_idx"
    ON "cost_events" ("provider", "occurred_at");
CREATE INDEX "cost_events_source_module_occurred_at_idx"
    ON "cost_events" ("source_module", "occurred_at");
CREATE INDEX "cost_events_service_type_occurred_at_idx"
    ON "cost_events" ("service_type", "occurred_at");
CREATE INDEX "cost_events_source_type_source_id_idx"
    ON "cost_events" ("source_type", "source_id");
CREATE INDEX "cost_events_occurred_at_idx"
    ON "cost_events" ("occurred_at");

-- Monthly partitions. Pre-create 24 months from launch month so we don't
-- bleed money on inserts that hit the default partition (default partition
-- inserts are slow and block ATTACH of overlapping ranges).
--
-- Production runbook: a Postgres function + pg_cron (or app cron) extends
-- the runway monthly. See packages/db/scripts/extend-cost-events-partitions.sql
-- and the README. For now, 24 months gets us through 2028-04 with zero ops.

DO $$
DECLARE
    start_date DATE := DATE '2026-05-01';
    months_ahead INT := 24;
    i INT;
    part_start DATE;
    part_end DATE;
    part_name TEXT;
BEGIN
    FOR i IN 0..months_ahead - 1 LOOP
        part_start := start_date + (i || ' months')::INTERVAL;
        part_end := start_date + ((i + 1) || ' months')::INTERVAL;
        part_name := 'cost_events_' || TO_CHAR(part_start, 'YYYY_MM');
        EXECUTE format(
            'CREATE TABLE %I PARTITION OF cost_events FOR VALUES FROM (%L) TO (%L);',
            part_name,
            part_start,
            part_end
        );
    END LOOP;
END $$;

-- Default partition catches any insert outside the pre-created range.
-- Loud alarm: queries hitting this should trigger a runway-extension job.
CREATE TABLE "cost_events_default" PARTITION OF "cost_events" DEFAULT;

-- Helper function to extend partition runway. Call from a monthly cron:
--   SELECT extend_cost_events_partitions(6);
-- Idempotent — skips months that already exist.
--
-- Timezone: month boundaries are computed via NOW() AT TIME ZONE 'UTC',
-- not CURRENT_DATE, so the cron is timezone-independent. Without the
-- explicit cast, a session with a non-UTC TZ (e.g. someone running this
-- via pgAdmin in a local TZ near month boundary) could create partitions
-- one month off. Postgres clusters are usually UTC, but don't rely on it.
CREATE OR REPLACE FUNCTION extend_cost_events_partitions(months_ahead INT)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
    i INT;
    part_start DATE;
    part_end DATE;
    part_name TEXT;
    existing INT;
BEGIN
    -- Match the initial-creation DO block above: 0..months_ahead - 1
    -- (exclusive upper bound) so extend_cost_events_partitions(6) creates
    -- exactly 6 partitions, not 7. Off-by-one safety in case the cron is
    -- ever tuned to pass the precise remaining-month count.
    FOR i IN 0..months_ahead - 1 LOOP
        part_start := DATE_TRUNC('month', (NOW() AT TIME ZONE 'UTC'))::DATE
                      + (i || ' months')::INTERVAL;
        part_end := part_start + INTERVAL '1 month';
        part_name := 'cost_events_' || TO_CHAR(part_start, 'YYYY_MM');
        SELECT COUNT(*) INTO existing
            FROM pg_class
            WHERE relname = part_name;
        IF existing = 0 THEN
            EXECUTE format(
                'CREATE TABLE %I PARTITION OF cost_events FOR VALUES FROM (%L) TO (%L);',
                part_name,
                part_start,
                part_end
            );
        END IF;
    END LOOP;
END $$;
