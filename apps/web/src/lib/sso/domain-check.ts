import { DomainStatus } from "@thorneai/db";

import { prisma } from "@/lib/prisma";

export async function getOrgVerifiedSsoDomains(
  organizationId: string,
): Promise<string[]> {
  const domains = await prisma.ssoDomain.findMany({
    where: {
      organizationId,
      verificationStatus: DomainStatus.VERIFIED,
      ssoConfig: { enabled: true },
    },
    select: { domain: true },
  });
  return domains.map((d) => d.domain.toLowerCase());
}
