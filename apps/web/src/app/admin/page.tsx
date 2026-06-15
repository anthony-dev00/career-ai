import { redirect } from "next/navigation";
import { getSessionFromCookies } from "@/lib/auth";

export default async function AdminPage() {
  const session = await getSessionFromCookies("admin");
  if (session?.user?.isAdmin) {
    redirect("/admin/dashboard");
  }
  redirect("/admin/login");
}
