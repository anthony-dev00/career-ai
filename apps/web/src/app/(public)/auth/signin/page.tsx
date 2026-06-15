import { redirect } from "next/navigation";

import { getSessionFromCookies } from "@/lib/auth";
import { Navbar } from "@/components/Navbar";

import SignInClient from "./SignInClient";

const REASON_MESSAGES: Record<string, string> = {
  expired: "Your session has expired. Please sign in again.",
  security:
    "Your session was terminated for security reasons. Please sign in again.",
  error: "Something went wrong. Please sign in again.",
};

export default async function SignIn({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const session = await getSessionFromCookies("user");
  if (session?.user) {
    // Admins have no org membership and would trip ORGANIZATION_NOT_SELECTED
    // on the user dashboard — route them to /admin/dashboard instead.
    redirect(session.user.isAdmin ? "/admin/dashboard" : "/dashboard");
  }
  const { reason } = await searchParams;
  const reasonMessage = reason ? (REASON_MESSAGES[reason] ?? null) : null;
  return (
    <>
      <Navbar />
      <SignInClient reasonMessage={reasonMessage} />
    </>
  );
}
