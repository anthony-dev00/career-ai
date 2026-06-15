-- CreateEnum
CREATE TYPE "SsoProvider" AS ENUM ('GOOGLE_OIDC', 'MICROSOFT_OIDC', 'OKTA_OIDC', 'GENERIC_SAML', 'CLEVER', 'CLASSLINK');

-- CreateEnum
CREATE TYPE "SsoProtocol" AS ENUM ('OIDC', 'SAML');

-- CreateEnum
CREATE TYPE "ProvisioningMode" AS ENUM ('AUTO_PROVISION', 'INVITE_REQUIRED');

-- CreateEnum
CREATE TYPE "DomainStatus" AS ENUM ('PENDING', 'VERIFIED', 'FAILED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "MappingOperator" AS ENUM ('EQUALS', 'CONTAINS', 'STARTS_WITH', 'REGEX');

-- CreateEnum
CREATE TYPE "ActorType" AS ENUM ('USER', 'ORG_ADMIN', 'SYSTEM_ADMIN', 'SCIM', 'SYSTEM');

-- CreateEnum
CREATE TYPE "ProvisionSource" AS ENUM ('MANUAL', 'INVITE', 'SSO_AUTO', 'SCIM', 'CLEVER', 'CLASSLINK');

-- CreateEnum
CREATE TYPE "SsoAuditEvent" AS ENUM ('SSO_CONFIG_CREATED', 'SSO_CONFIG_UPDATED', 'SSO_CONFIG_ENABLED', 'SSO_CONFIG_DISABLED', 'DOMAIN_VERIFICATION_INITIATED', 'DOMAIN_VERIFIED', 'DOMAIN_VERIFICATION_FAILED', 'DOMAIN_REMOVED', 'CERT_UPLOADED', 'CERT_ROTATED', 'CERT_EXPIRED_WARNING', 'CERT_AUTO_ROTATED', 'SSO_LOGIN_SUCCESS', 'SSO_LOGIN_FAILED', 'SSO_LOGOUT', 'SLO_INITIATED', 'SLO_COMPLETED', 'PASSWORD_LOGIN_BLOCKED', 'BREAK_GLASS_ACTIVATED', 'BREAK_GLASS_DEACTIVATED', 'IDENTITY_LINKED', 'IDENTITY_UNLINKED', 'ACCOUNT_MIGRATED', 'USER_AUTO_PROVISIONED', 'USER_DEPROVISIONED', 'ROLE_MAPPED_FROM_IDP', 'ROLE_MANUALLY_OVERRIDDEN', 'SCIM_USER_CREATED', 'SCIM_USER_UPDATED', 'SCIM_USER_DEACTIVATED', 'SCIM_GROUP_CREATED', 'SCIM_GROUP_UPDATED', 'SCIM_GROUP_DELETED', 'SCIM_SYNC_COMPLETED', 'TOKEN_REVOKED', 'TOKEN_REUSE_DETECTED', 'REFRESH_TOKEN_ROTATED', 'AUDIT_REPORT_GENERATED', 'AUDIT_REPORT_EXPORTED');

-- AlterTable
ALTER TABLE "organization_members" ADD COLUMN     "provisioned_by" "ProvisionSource" NOT NULL DEFAULT 'MANUAL',
ADD COLUMN     "sso_role_override" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "login_slug" TEXT;

-- CreateTable
CREATE TABLE "sso_configs" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "provider" "SsoProvider" NOT NULL,
    "protocol" "SsoProtocol" NOT NULL,
    "client_id" TEXT,
    "client_secret" TEXT,
    "issuer_url" TEXT,
    "idp_entity_id" TEXT,
    "idp_sso_url" TEXT,
    "idp_slo_url" TEXT,
    "idp_metadata_url" TEXT,
    "provisioning_mode" "ProvisioningMode" NOT NULL,
    "password_fallback" BOOLEAN NOT NULL DEFAULT true,
    "default_role" "OrganizationMemberRole" NOT NULL DEFAULT 'STUDENT',
    "session_ttl_hours" INTEGER NOT NULL DEFAULT 24,
    "enforce_sso" BOOLEAN NOT NULL DEFAULT false,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "verified_at" TIMESTAMP(3),
    "break_glass_active_until" TIMESTAMP(3),
    "break_glass_activated_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sso_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sso_domains" (
    "id" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "sso_config_id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "verification_token" TEXT NOT NULL,
    "verification_status" "DomainStatus" NOT NULL DEFAULT 'PENDING',
    "verified_at" TIMESTAMP(3),
    "last_checked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sso_domains_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sso_certificates" (
    "id" TEXT NOT NULL,
    "sso_config_id" TEXT NOT NULL,
    "x509_cert" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT true,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "rotated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sso_certificates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sso_identities" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "provider" "SsoProvider" NOT NULL,
    "provider_user_id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "attributes" JSONB,
    "linked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_login_at" TIMESTAMP(3),

    CONSTRAINT "sso_identities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sso_role_mappings" (
    "id" TEXT NOT NULL,
    "sso_config_id" TEXT NOT NULL,
    "attribute" TEXT NOT NULL,
    "operator" "MappingOperator" NOT NULL,
    "value" TEXT NOT NULL,
    "role" "OrganizationMemberRole" NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "sso_role_mappings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "family_id" TEXT NOT NULL,
    "sso_identity_id" TEXT,
    "user_agent" TEXT,
    "ip_address" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "revoked_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "token_revocations" (
    "id" TEXT NOT NULL,
    "jti" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "token_revocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scim_configs" (
    "id" TEXT NOT NULL,
    "sso_config_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "last_sync_at" TIMESTAMP(3),
    "total_users" INTEGER NOT NULL DEFAULT 0,
    "total_groups" INTEGER NOT NULL DEFAULT 0,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scim_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scim_groups" (
    "id" TEXT NOT NULL,
    "external_id" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "sso_config_id" TEXT NOT NULL,

    CONSTRAINT "scim_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scim_group_members" (
    "id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "external_id" TEXT NOT NULL,

    CONSTRAINT "scim_group_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sso_audit_logs" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT,
    "user_id" TEXT,
    "actor_id" TEXT,
    "actor_type" "ActorType" NOT NULL,
    "event" "SsoAuditEvent" NOT NULL,
    "previous_state" JSONB,
    "new_state" JSONB,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sso_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sso_configs_organization_id_provider_key" ON "sso_configs"("organization_id", "provider");

-- CreateIndex
CREATE UNIQUE INDEX "sso_domains_domain_key" ON "sso_domains"("domain");

-- CreateIndex
CREATE UNIQUE INDEX "sso_domains_verification_token_key" ON "sso_domains"("verification_token");

-- CreateIndex
CREATE INDEX "sso_domains_organization_id_idx" ON "sso_domains"("organization_id");

-- CreateIndex
CREATE INDEX "sso_certificates_sso_config_id_idx" ON "sso_certificates"("sso_config_id");

-- CreateIndex
CREATE INDEX "sso_identities_user_id_idx" ON "sso_identities"("user_id");

-- CreateIndex
CREATE INDEX "sso_identities_email_idx" ON "sso_identities"("email");

-- CreateIndex
CREATE UNIQUE INDEX "sso_identities_provider_provider_user_id_key" ON "sso_identities"("provider", "provider_user_id");

-- CreateIndex
CREATE INDEX "sso_role_mappings_sso_config_id_idx" ON "sso_role_mappings"("sso_config_id");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_family_id_idx" ON "refresh_tokens"("family_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_expires_at_idx" ON "refresh_tokens"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "token_revocations_jti_key" ON "token_revocations"("jti");

-- CreateIndex
CREATE INDEX "token_revocations_jti_idx" ON "token_revocations"("jti");

-- CreateIndex
CREATE INDEX "token_revocations_expires_at_idx" ON "token_revocations"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "scim_configs_sso_config_id_key" ON "scim_configs"("sso_config_id");

-- CreateIndex
CREATE UNIQUE INDEX "scim_groups_sso_config_id_external_id_key" ON "scim_groups"("sso_config_id", "external_id");

-- CreateIndex
CREATE UNIQUE INDEX "scim_group_members_group_id_user_id_key" ON "scim_group_members"("group_id", "user_id");

-- CreateIndex
CREATE INDEX "sso_audit_logs_organization_id_created_at_idx" ON "sso_audit_logs"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "sso_audit_logs_user_id_created_at_idx" ON "sso_audit_logs"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "sso_audit_logs_event_created_at_idx" ON "sso_audit_logs"("event", "created_at");

-- CreateIndex
CREATE INDEX "class_announcements_author_id_idx" ON "class_announcements"("author_id");

-- CreateIndex
CREATE UNIQUE INDEX "organizations_login_slug_key" ON "organizations"("login_slug");

-- AddForeignKey
ALTER TABLE "sso_configs" ADD CONSTRAINT "sso_configs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sso_domains" ADD CONSTRAINT "sso_domains_sso_config_id_fkey" FOREIGN KEY ("sso_config_id") REFERENCES "sso_configs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sso_domains" ADD CONSTRAINT "sso_domains_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sso_certificates" ADD CONSTRAINT "sso_certificates_sso_config_id_fkey" FOREIGN KEY ("sso_config_id") REFERENCES "sso_configs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sso_identities" ADD CONSTRAINT "sso_identities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sso_role_mappings" ADD CONSTRAINT "sso_role_mappings_sso_config_id_fkey" FOREIGN KEY ("sso_config_id") REFERENCES "sso_configs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_sso_identity_id_fkey" FOREIGN KEY ("sso_identity_id") REFERENCES "sso_identities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scim_configs" ADD CONSTRAINT "scim_configs_sso_config_id_fkey" FOREIGN KEY ("sso_config_id") REFERENCES "sso_configs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scim_group_members" ADD CONSTRAINT "scim_group_members_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "scim_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
