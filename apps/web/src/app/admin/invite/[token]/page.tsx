import { notFound } from "next/navigation";

import { AdminInviteAcceptCard } from "@/components/admin/invite/AdminInviteAcceptCard";
import { prisma } from "@/lib/prisma";

export default async function AdminInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  // Admin invites live on UserInvite with adminRole set (organizationId null).
  const invite = await prisma.userInvite.findUnique({
    where: { token },
    select: {
      token: true,
      email: true,
      name: true,
      adminRole: true,
      expiresAt: true,
      redeemedAt: true,
      revokedAt: true,
    },
  });

  if (!invite || !invite.adminRole) {
    notFound();
  }

  const revoked = Boolean(invite.revokedAt);
  const redeemed = !revoked && Boolean(invite.redeemedAt);
  const expired = !revoked && !redeemed && invite.expiresAt < new Date();

  return (
    <AdminInviteAcceptCard
      token={invite.token}
      email={invite.email}
      name={invite.name}
      expired={expired}
      revoked={revoked}
      redeemed={redeemed}
    />
  );
}
