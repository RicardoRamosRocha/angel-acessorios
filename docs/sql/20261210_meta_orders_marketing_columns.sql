-- Angel Acessórios / Meta Conversions API
-- Idempotent production script for the two marketing columns only.
-- Execute only after verifying the target PostgreSQL database is Neon production.

BEGIN;

ALTER TABLE "Orders"
    ADD COLUMN IF NOT EXISTS "MarketingConsentGranted" boolean NOT NULL DEFAULT FALSE;

INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
VALUES ('20261210100000_AddMarketingConsentToOrders', '8.0.34')
ON CONFLICT ("MigrationId") DO NOTHING;

COMMIT;

BEGIN;

ALTER TABLE "Orders"
    ADD COLUMN IF NOT EXISTS "MarketingUserAgent" character varying(512);

INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
VALUES ('20261210110000_AddMarketingUserAgentToOrders', '8.0.34')
ON CONFLICT ("MigrationId") DO NOTHING;

COMMIT;
