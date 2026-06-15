-- Hot lookups on the unified User table benefit from a couple of targeted
-- indexes:
--
--   1. role     — admin pages frequently filter for role='admin' and the
--                 RBAC layer reads .role for every authenticated request.
--
--   2. banned   — sign-in / session refresh checks `banned = true` to fail
--                 fast on disabled accounts. The vast majority of rows have
--                 `banned = false`, so a partial index keeps the index tiny
--                 and only covers the small set of currently-banned users.
CREATE INDEX IF NOT EXISTS "users_role_idx" ON "users"("role");
CREATE INDEX IF NOT EXISTS "users_banned_active_idx" ON "users"("banned") WHERE "banned" = true;
