import { redirect } from "next/navigation";

import { OrganizationForm } from "@/components/admin/OrganizationForm";
import {
  AdminPage,
  AdminPageHeader,
} from "@/components/admin/layout/AdminPage";
import { getSessionFromCookies } from "@/lib/auth";

export default async function NewOrganizationPage() {
  const session = await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) {
    redirect("/admin/login");
  }

  return (
    <AdminPage>
      <AdminPageHeader
        title="New organization"
        description="Create a workspace and assign budgets."
      />
      <OrganizationForm />
    </AdminPage>
  );
}
