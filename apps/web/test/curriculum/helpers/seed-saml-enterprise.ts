import { prisma } from "@thorneai/db";
import { buildSamlConfig } from "../../../../auth/test/helpers/saml-idp";

const AUTH_BASE_URL = "http://127.0.0.1:4000";
const WEB_BASE_URL = "http://127.0.0.1:3000";
const E2E_IDP_SSO_URL = `${WEB_BASE_URL}/__test__/saml-idp/sso`;

async function main() {
  const suffix = Date.now();
  const owner = await prisma.user.create({
    data: {
      email: `saml-owner-${suffix}@enterprise-e2e.example`,
      name: "Enterprise SAML Owner",
      status: "ACTIVE",
    },
  });
  const org = await prisma.organization.create({
    data: {
      name: `Enterprise SAML E2E ${suffix}`,
      slug: `enterprise-saml-e2e-${suffix}`,
      createdByUserId: owner.id,
      loginSlug: `enterprise-saml-e2e-${suffix}`,
      tokenStartDate: new Date(),
      tokensMonthly: 1000,
    },
  });
  await prisma.organizationMember.create({
    data: {
      organizationId: org.id,
      userId: owner.id,
      role: "ORG_ADMIN",
      status: "ACTIVE",
    },
  });

  const sso = await prisma.ssoConfig.create({
    data: {
      organizationId: org.id,
      provider: "GENERIC_SAML",
      protocol: "SAML",
      provisioningMode: "AUTO_PROVISION",
      passwordFallback: false,
      enforceSSO: true,
      enabled: true,
      verifiedAt: new Date(),
      issuerUrl: `${AUTH_BASE_URL}/saml/${suffix}/metadata`,
      idpEntityId: "https://idp.enterprise.example/metadata",
      idpSsoUrl: E2E_IDP_SSO_URL,
      idpSloUrl: "https://idp.enterprise.example/slo",
      primaryDomain: "enterprise-e2e.example",
      createdByUserId: owner.id,
      defaultRole: "STUDENT",
    },
  });

  const samlConfig = buildSamlConfig({
    authBaseUrl: AUTH_BASE_URL,
    providerId: sso.id,
    callbackUrl: `${WEB_BASE_URL}/dashboard`,
    idpSsoUrl: E2E_IDP_SSO_URL,
  });
  await prisma.ssoConfig.update({
    where: { id: sso.id },
    data: {
      issuerUrl: samlConfig.issuer,
      samlConfig: JSON.stringify(samlConfig),
    },
  });

  console.log(JSON.stringify({ organizationId: org.id, ssoConfigId: sso.id }));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
