import crypto from "crypto";

import { prisma } from "@/lib/prisma";

import ResetPasswordClient from "./ResetPasswordClient";

type ResetPasswordPageProps = {
  params: Promise<{ id: string }>;
};

export default async function ResetPasswordPage({
  params,
}: ResetPasswordPageProps) {
  const { id } = await params;

  const tokenHash = crypto.createHash("sha256").update(id).digest("hex");

  let token = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    select: { expiresAt: true },
  });

  // Legacy fallback: cuid-based tokens created before tokenHash migration
  if (!token) {
    token = await prisma.passwordResetToken.findUnique({
      where: { id },
      select: { expiresAt: true },
    });
  }

  const expired = !token || token.expiresAt < new Date();

  return <ResetPasswordClient tokenId={id} expired={expired} />;
}
