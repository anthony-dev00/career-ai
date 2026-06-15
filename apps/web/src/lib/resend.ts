import { Resend } from "resend";

import type { AdminRole } from "@thorneai/db";

import AdminAssignmentChangedEmail from "@/components/emails/AdminAssignmentChangedEmail";
import AdminInviteEmail from "@/components/emails/AdminInviteEmail";
import AdminRoleChangedEmail from "@/components/emails/AdminRoleChangedEmail";
import PasswordResetEmail from "@/components/emails/PasswordResetEmail";
import UserInviteEmail from "@/components/emails/UserInviteEmail";
import WorkSimulationReadyEmail from "@/components/emails/WorkSimulationReadyEmail";

const resendApiKey = process.env.RESEND_API_KEY;

export const resend = resendApiKey ? new Resend(resendApiKey) : null;

export async function sendUserInviteEmail(options: {
  to: string;
  name: string;
  signupUrl: string;
  expiresAt: Date;
}) {
  if (!resend) {
    throw new Error("RESEND_API_KEY is not configured");
  }
  const from = process.env.RESEND_FROM ?? "thorneai@thorneconsultingco.com";

  return resend.emails.send({
    from,
    to: options.to,
    subject: `MyThorneAI Signup Invitation`,
    react: UserInviteEmail({
      name: options.name,
      signupUrl: options.signupUrl,
      expiresAt: options.expiresAt,
    }),
  });
}

export async function sendPasswordResetEmail(options: {
  to: string;
  name: string;
  resetUrl: string;
  expiresAt: Date;
}) {
  if (!resend) {
    throw new Error("RESEND_API_KEY is not configured");
  }

  const from = process.env.RESEND_FROM ?? "thorneai@thorneconsultingco.com";

  return resend.emails.send({
    from,
    to: options.to,
    subject: "Reset your MyThorneAI password",
    react: PasswordResetEmail({
      name: options.name,
      resetUrl: options.resetUrl,
      expiresAt: options.expiresAt,
    }),
  });
}

export async function sendAdminInviteEmail(options: {
  to: string;
  name: string;
  role: AdminRole;
  inviteUrl: string;
  expiresAt: Date;
}) {
  if (!resend) {
    throw new Error("RESEND_API_KEY is not configured");
  }

  const from = process.env.RESEND_FROM ?? "thorneai@thorneconsultingco.com";

  return resend.emails.send({
    from,
    to: options.to,
    subject: "You've been invited to the ThorneAI admin portal",
    react: AdminInviteEmail({
      name: options.name,
      role: options.role,
      inviteUrl: options.inviteUrl,
      expiresAt: options.expiresAt,
    }),
  });
}

export async function sendWorkSimulationReadyEmail(options: {
  to: string;
  name: string;
  sessionName: string;
  cluster: string | null;
  role: string | null;
  overviewUrl: string;
  firstSceneUrl: string | null;
}) {
  if (!resend) {
    throw new Error("RESEND_API_KEY is not configured");
  }

  const from = process.env.RESEND_FROM ?? "thorneai@thorneconsultingco.com";

  return resend.emails.send({
    from,
    to: options.to,
    subject: "Your MyThorneAI work simulation is ready",
    react: WorkSimulationReadyEmail({
      name: options.name,
      sessionName: options.sessionName,
      cluster: options.cluster,
      role: options.role,
      overviewUrl: options.overviewUrl,
      firstSceneUrl: options.firstSceneUrl,
    }),
  });
}

export async function sendAdminRoleChangedEmail(options: {
  to: string;
  name: string;
  oldRole: AdminRole;
  newRole: AdminRole;
}) {
  if (!resend) {
    throw new Error("RESEND_API_KEY is not configured");
  }

  const from = process.env.RESEND_FROM ?? "thorneai@thorneconsultingco.com";

  return resend.emails.send({
    from,
    to: options.to,
    subject: "Your ThorneAI admin role has been updated",
    react: AdminRoleChangedEmail({
      name: options.name,
      oldRole: options.oldRole,
      newRole: options.newRole,
    }),
  });
}

export async function sendAdminAssignmentChangedEmail(options: {
  to: string;
  name: string;
  organizationNames: string[];
}) {
  if (!resend) {
    throw new Error("RESEND_API_KEY is not configured");
  }

  const from = process.env.RESEND_FROM ?? "thorneai@thorneconsultingco.com";

  return resend.emails.send({
    from,
    to: options.to,
    subject: "Your ThorneAI organization assignments have been updated",
    react: AdminAssignmentChangedEmail({
      name: options.name,
      organizationNames: options.organizationNames,
    }),
  });
}
