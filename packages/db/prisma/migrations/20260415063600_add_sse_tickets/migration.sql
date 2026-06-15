-- D3: Opaque single-use SSE auth tickets.
--
-- See schema.prisma SseTicket model for the full security rationale. Summary:
-- replaces the previous practice of putting raw JWTs in EventSource query
-- strings (which leak via referer headers, browser history, web-server logs,
-- and CDN logs) with a short-lived (≤30s), single-use random token. The id IS
-- the ticket value itself — base64url-encoded 256-bit random.

CREATE TABLE "sse_tickets" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "consumed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "sse_tickets_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "sse_tickets_user_id_idx" ON "sse_tickets" ("user_id");
CREATE INDEX "sse_tickets_expires_at_idx" ON "sse_tickets" ("expires_at");

ALTER TABLE "sse_tickets"
  ADD CONSTRAINT "sse_tickets_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
