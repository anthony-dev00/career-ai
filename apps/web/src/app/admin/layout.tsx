import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionFromCookies } from "@/lib/auth";
import { AdminPanelShell } from "@/components/admin/AdminPanelShell";
import { AdminHydrationBoundary } from "@/components/admin/providers/AdminHydrationBoundary";
import { AdminQueryProvider } from "@/components/admin/providers/AdminQueryProvider";
import { AdminRbacProvider } from "@/components/admin/providers/AdminRbacProvider";
import { getAdminPermissions } from "@/lib/admin/rbac";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";

const ADMIN_PUBLIC_PATHS = ["/admin/login", "/admin/signup", "/admin/invite"];

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const headersList = await headers();
  const pathname = headersList.get("x-pathname") ?? "";
  const isPublicPath = ADMIN_PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  const session = await getSessionFromCookies("admin");

  const rbac = await getAdminPermissions(session);
  if (!rbac && !isPublicPath) redirect("/admin/login");

  if (!rbac) {
    return (
      <AdminQueryProvider>
        {children}
        <SonnerToaster richColors position="top-right" />
      </AdminQueryProvider>
    );
  }

  return (
    <AdminQueryProvider>
      <AdminHydrationBoundary>
        <AdminRbacProvider value={rbac}>
          <AdminPanelShell
            rbac={rbac}
            adminName={session?.user?.name ?? null}
          >
            {children}
          </AdminPanelShell>
        </AdminRbacProvider>
      </AdminHydrationBoundary>
      <SonnerToaster richColors position="top-right" />
    </AdminQueryProvider>
  );
}
