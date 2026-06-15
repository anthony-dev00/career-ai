import { redirect } from "next/navigation";

import { AdminAuthCard } from "@/components/admin/AdminAuthCard";
import { getSessionFromCookies } from "@/lib/auth";
import { getAdminCount } from "@/lib/admin/get-admin-count";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminSignupPage() {
  const session = await getSessionFromCookies("admin");
  if (session?.user?.isAdmin) {
    redirect("/admin/dashboard");
  }

  const adminCount = await getAdminCount();
  if (typeof adminCount === "number" && adminCount > 0) {
    redirect("/admin/login");
  }

  return <AdminAuthCard mode="signup" />;
}
