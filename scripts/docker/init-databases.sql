-- Additional databases created on first Postgres start.
-- The primary `thorneai` database is created via POSTGRES_DB env var.
-- This script runs once via docker-entrypoint-initdb.d.

CREATE DATABASE inngest;
CREATE DATABASE "thorneai-ai-sessions";
