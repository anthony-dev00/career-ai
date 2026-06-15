import { redirect } from "next/navigation";

import { getSessionFromCookies } from "@/lib/auth";
import { Navbar } from "@/components/Navbar";

import SignUpClient from "./SignUpClient";

export default async function SignUp() {
  const session = await getSessionFromCookies("user");
  if (session?.user) {
    redirect(session.user.isAdmin ? "/admin/dashboard" : "/dashboard");
  }
  return (
    <>
      <Navbar />
      <SignUpClient />
    </>
  );
}
