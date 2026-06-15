import { redirect } from "next/navigation";

import { getSessionFromCookies } from "@/lib/auth";

import ForgotPasswordClient from "./ForgotPasswordClient";

export default async function ForgotPasswordPage() {
  const session = await getSessionFromCookies("user");
  if (session?.user) {
    redirect(session.user.isAdmin ? "/admin/dashboard" : "/dashboard");
  }
  return <ForgotPasswordClient />;
}
