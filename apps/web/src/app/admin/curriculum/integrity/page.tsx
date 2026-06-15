import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import {
  AdminPage,
  AdminPageHeader,
  AdminPageSection,
} from "@/components/admin/layout/AdminPage";
import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = {
  title: "Curriculum Doc Integrity",
};

const INTEGRITY_PATH = "/admin/curriculum/integrity";

function shortHash(hash: string | null | undefined): string {
  if (!hash) return "—";
  return hash.slice(0, 12);
}

function formatRelative(date: Date): string {
  const diffMs = Date.now() - date.getTime();
  const diffSec = Math.round(diffMs / 1000);
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  return `${diffDay}d ago`;
}

async function resolveAlertAction(formData: FormData) {
  "use server";

  const session = await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) {
    redirect("/admin/login");
  }

  const alertId = String(formData.get("alertId") ?? "").trim();
  if (!alertId) return;

  const note = String(formData.get("note") ?? "").trim();

  await prisma.curriculumDocIntegrityAlert.update({
    where: { id: alertId },
    data: {
      resolvedAt: new Date(),
      resolvedBy: session.user.email ?? session.user.id,
      resolvedNote: note.length > 0 ? note : null,
    },
  });

  revalidatePath(INTEGRITY_PATH);
}

export default async function CurriculumIntegrityPage() {
  const session = await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) {
    redirect("/admin/login");
  }

  const alerts = await prisma.curriculumDocIntegrityAlert.findMany({
    where: { resolvedAt: null },
    orderBy: { checkedAt: "desc" },
    take: 100,
  });

  const docIds = Array.from(new Set(alerts.map((a) => a.docId)));
  const docs = docIds.length
    ? await prisma.curriculumDoc.findMany({
        where: { id: { in: docIds } },
        select: {
          id: true,
          scope: true,
          targetType: true,
          targetId: true,
        },
      })
    : [];
  const docById = new Map(docs.map((doc) => [doc.id, doc]));

  const alertCount = alerts.length;

  return (
    <AdminPage>
      <AdminPageHeader
        title={`Doc Integrity Alerts (${alertCount})`}
        description="Open alerts raised by the nightly integrity checker. Each row means the replayed Plate tree for a CurriculumDoc did not match its stored latest content hash."
      />

      {alertCount === 0 ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          0 open alerts. All curriculum docs passed the last integrity check.
        </div>
      ) : (
        <AdminPageSection contentClassName="p-0 overflow-x-auto">
          <table className="min-w-full divide-y divide-border text-sm">
            <thead className="bg-muted/40">
              <tr>
                <th className="px-4 py-2 text-left font-medium text-muted-foreground">
                  Doc
                </th>
                <th className="px-4 py-2 text-left font-medium text-muted-foreground">
                  Target
                </th>
                <th className="px-4 py-2 text-left font-medium text-muted-foreground">
                  Expected
                </th>
                <th className="px-4 py-2 text-left font-medium text-muted-foreground">
                  Actual
                </th>
                <th className="px-4 py-2 text-left font-medium text-muted-foreground">
                  Updates
                </th>
                <th className="px-4 py-2 text-left font-medium text-muted-foreground">
                  Checked
                </th>
                <th className="px-4 py-2 text-left font-medium text-muted-foreground">
                  Resolve
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {alerts.map((alert) => {
                const doc = docById.get(alert.docId);
                const targetLabel = doc
                  ? `${doc.scope}/${doc.targetType}/${doc.targetId}`
                  : "(doc not found)";
                return (
                  <tr key={alert.id} className="align-top">
                    <td className="px-4 py-3 font-mono text-xs">
                      <Link
                        href={`/admin/curriculum/docs/${alert.docId}`}
                        className="text-primary underline-offset-2 hover:underline"
                      >
                        {alert.docId}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {targetLabel}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {shortHash(alert.expectedHash)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-red-600">
                      {shortHash(alert.actualHash)}
                    </td>
                    <td className="px-4 py-3 text-xs">{alert.updateCount}</td>
                    <td
                      className="px-4 py-3 text-xs text-muted-foreground"
                      title={alert.checkedAt.toISOString()}
                    >
                      {formatRelative(alert.checkedAt)}
                    </td>
                    <td className="px-4 py-3">
                      <form
                        action={resolveAlertAction}
                        className="flex flex-col gap-2"
                      >
                        <input
                          type="hidden"
                          name="alertId"
                          value={alert.id}
                        />
                        <textarea
                          name="note"
                          rows={2}
                          placeholder="Resolution note (optional)"
                          className="w-56 rounded-md border border-border bg-background px-2 py-1 text-xs focus:border-primary focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="w-fit rounded-md bg-primary px-3 py-1 text-xs font-medium text-primary-foreground hover:bg-primary/90"
                        >
                          Mark Resolved
                        </button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </AdminPageSection>
      )}
    </AdminPage>
  );
}
