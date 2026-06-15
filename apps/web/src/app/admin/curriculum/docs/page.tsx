import Link from "next/link";
import { redirect } from "next/navigation";

import {
  AdminPage,
  AdminPageHeader,
  AdminPageSection,
} from "@/components/admin/layout/AdminPage";
import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{
    scope?: string;
    targetType?: string;
    q?: string;
  }>;
}

export default async function CurriculumDocsIndexPage({
  searchParams,
}: PageProps) {
  const session = await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) redirect("/admin/login");

  const { scope, targetType, q } = await searchParams;

  const docs = await prisma.curriculumDoc.findMany({
    where: {
      ...(scope ? { scope: scope as "MASTER" | "ORG" | "CLASS" } : {}),
      ...(targetType ? { targetType } : {}),
      ...(q
        ? {
            OR: [
              { id: { contains: q } },
              { targetId: { contains: q } },
            ],
          }
        : {}),
    },
    orderBy: { updatedAt: "desc" },
    take: 100,
    select: {
      id: true,
      scope: true,
      targetType: true,
      targetId: true,
      updatedAt: true,
      parentDocId: true,
      _count: { select: { updates: true, versions: true, branches: true } },
    },
  });

  const totalByScope = await prisma.curriculumDoc.groupBy({
    by: ["scope"],
    _count: true,
  });

  return (
    <AdminPage>
      <AdminPageHeader
        title="Curriculum Docs"
        description="Browse CurriculumDoc rows. Click any doc to open the inspector."
        actions={
          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
            {totalByScope.map((g) => (
              <span
                key={g.scope}
                className="rounded-full bg-muted px-2 py-0.5 font-mono"
              >
                {g.scope}: {g._count}
              </span>
            ))}
          </div>
        }
      />

      <form
        action="/admin/curriculum/docs"
        method="get"
        className="flex flex-wrap items-end gap-2 rounded-xl border bg-card p-3 text-sm shadow-sm"
      >
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Scope</span>
          <select
            name="scope"
            defaultValue={scope ?? ""}
            className="rounded-md border border-border bg-background px-2 py-1.5"
          >
            <option value="">All</option>
            <option value="MASTER">MASTER</option>
            <option value="ORG">ORG</option>
            <option value="CLASS">CLASS</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Target type</span>
          <input
            type="text"
            name="targetType"
            defaultValue={targetType ?? ""}
            placeholder="lesson"
            className="rounded-md border border-border bg-background px-2 py-1.5"
          />
        </label>
        <label className="flex flex-1 flex-col gap-1">
          <span className="text-xs text-muted-foreground">
            Search id or targetId
          </span>
          <input
            type="text"
            name="q"
            defaultValue={q ?? ""}
            className="rounded-md border border-border bg-background px-2 py-1.5"
          />
        </label>
        <button
          type="submit"
          className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Filter
        </button>
      </form>

      <AdminPageSection contentClassName="p-0 overflow-x-auto">
        <table className="min-w-full divide-y divide-border text-sm">
          <thead className="bg-muted/40">
            <tr>
              <th className="px-4 py-2 text-left font-medium text-muted-foreground">
                Doc
              </th>
              <th className="px-4 py-2 text-left font-medium text-muted-foreground">
                Scope
              </th>
              <th className="px-4 py-2 text-left font-medium text-muted-foreground">
                Target
              </th>
              <th className="px-4 py-2 text-left font-medium text-muted-foreground">
                Updates
              </th>
              <th className="px-4 py-2 text-left font-medium text-muted-foreground">
                Versions
              </th>
              <th className="px-4 py-2 text-left font-medium text-muted-foreground">
                Branches
              </th>
              <th className="px-4 py-2 text-left font-medium text-muted-foreground">
                Updated
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {docs.map((d) => (
              <tr key={d.id}>
                <td className="px-4 py-2 font-mono text-xs">
                  <Link
                    href={`/admin/curriculum/docs/${d.id}`}
                    className="text-primary underline-offset-2 hover:underline"
                  >
                    {d.id}
                  </Link>
                </td>
                <td className="px-4 py-2 text-xs">{d.scope}</td>
                <td className="px-4 py-2 font-mono text-xs text-muted-foreground">
                  {d.targetType} · {d.targetId}
                </td>
                <td className="px-4 py-2 text-xs">{d._count.updates}</td>
                <td className="px-4 py-2 text-xs">{d._count.versions}</td>
                <td className="px-4 py-2 text-xs">{d._count.branches}</td>
                <td className="px-4 py-2 text-xs text-muted-foreground">
                  {new Date(d.updatedAt).toISOString().slice(0, 19)}
                </td>
              </tr>
            ))}
            {docs.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-6 text-center text-sm text-muted-foreground"
                >
                  No docs match these filters.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </AdminPageSection>
    </AdminPage>
  );
}
