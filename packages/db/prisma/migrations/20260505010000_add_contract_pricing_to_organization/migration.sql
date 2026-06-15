-- B2B contract economics: revenue + per-token rate live on Organization.
-- Both nullable; pre-launch orgs without contracts surface "Revenue not set"
-- in the cost dashboard rather than implying $0 revenue.

ALTER TABLE "organizations"
    ADD COLUMN "price_per_token"     DECIMAL(10, 6),
    ADD COLUMN "contract_total_cents" INTEGER;
