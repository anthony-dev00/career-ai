import { notFound } from "next/navigation";

import { InviteClient } from "./InviteClient";
import { prisma } from "@/lib/prisma";

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await prisma.userInvite.findUnique({
    where: { token },
    include: {
      organization: {
        select: { name: true },
      },
    },
  });

  // This page renders org-scoped invites only. Admin invites
  // (adminRole set, organizationId null) live at /admin/invite/[token].
  if (!invite || !invite.organizationId || invite.adminRole !== null) {
    notFound();
  }

  const revoked = Boolean(invite.revokedAt);
  const expired = !revoked && (invite.expiresAt < new Date() || Boolean(invite.redeemedAt));

  // Query org's enabled SSO configs so the invite page can offer SSO acceptance
  const ssoConfigs = await prisma.ssoConfig.findMany({
    where: { organizationId: invite.organizationId, enabled: true },
    select: { id: true, provider: true, enforceSSO: true, passwordFallback: true },
  });

  return (
    <InviteClient
      token={invite.token}
      email={invite.email}
      name={invite.name}
      organizationName={invite.organization!.name}
      expiresAt={invite.expiresAt.toISOString()}
      expired={expired}
      revoked={revoked}
      ssoConfigs={ssoConfigs.length > 0 ? ssoConfigs : undefined}
    />
  );
}
