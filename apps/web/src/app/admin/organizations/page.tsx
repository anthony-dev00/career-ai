import { redirect } from "next/navigation";
import { QueryClient, dehydrate } from "@tanstack/react-query";
import { z } from "zod";

import { getSessionFromCookies } from "@/lib/auth";
import { adminQueryKeys } from "@/lib/admin/api/query-keys";
import { getAdminOrganizationsList } from "@/lib/admin/organizations";
import { OrganizationsPageClient } from "@/components/admin/OrganizationsPageClient";
import { AdminHydrationBoundary } from "@/components/admin/providers/AdminHydrationBoundary";
import { getAdminPermissions, PERMISSIONS } from "@/lib/admin/rbac";
import { AccessDenied } from "@/components/admin/AccessDenied";

const organizationsSearchSchema = z.object({
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z
    .enum(["name", "createdAt", "updatedAt", "tokensMonthly"])
    .default("createdAt"),
  sortDir: z.enum(["asc", "desc"]).default("desc"),
});

export default async function OrganizationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) {
    redirect("/admin/login");
  }

  const adminPerms = await getAdminPermissions(session);
  if (!adminPerms?.permissions.includes(PERMISSIONS.ORG_VIEW)) {
    return <AccessDenied />;
  }

  const incomingParams = await searchParams;
  const read = (key: string) => {
    const value = incomingParams[key];
    if (typeof value === "string") return value;
    if (Array.isArray(value)) return value[0];
    return undefined;
  };
  const parsed = organizationsSearchSchema.safeParse({
    search: read("search"),
    page: read("page"),
    pageSize: read("pageSize"),
    sortBy: read("sortBy"),
    sortDir: read("sortDir"),
  });
  const query = parsed.success ? parsed.data : organizationsSearchSchema.parse({});
  const initialData = await getAdminOrganizationsList(query);
  const queryClient = new QueryClient();
  queryClient.setQueryData(
    adminQueryKeys.organizations.list({
      search: query.search ?? "",
      page: query.page,
      pageSize: query.pageSize,
      sortBy: query.sortBy,
      sortDir: query.sortDir,
    }),
    initialData,
  );

  return (
    <AdminHydrationBoundary state={dehydrate(queryClient)}>
      <OrganizationsPageClient initialData={initialData} />
    </AdminHydrationBoundary>
  );
}
