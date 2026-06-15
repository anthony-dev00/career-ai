"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "react-hot-toast";
import { playError, playSuccess } from "@/lib/sound";
import { Check, X, Library } from "lucide-react";

import { Button } from "@/components/ui/button";
import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { manageTrail } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import { UnsubscribeConfirmDialog } from "./unsubscribe-confirm-dialog";
import type { OrgSubscriptionEntry } from "@/lib/curriculum/types";

interface SubscriptionManageClientProps {
  initialEntries: OrgSubscriptionEntry[];
}

const MODEL_TYPE_LABELS: Record<string, string> = {
  SIX_WEEK: "6 Weeks",
  NINE_WEEK: "9 Weeks",
  FIFTY_TWO_WEEK: "52 Weeks",
  ONE_SEMESTER: "1 Semester",
  TWO_SEMESTER: "2 Semesters",
};

export function SubscriptionManageClient({ initialEntries }: SubscriptionManageClientProps) {
  const [entries, setEntries] = useState(initialEntries);
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab");
  const visibleEntries = tab === "subscribed" ? entries.filter((e) => e.isSubscribed) : entries;
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [unsubTarget, setUnsubTarget] = useState<OrgSubscriptionEntry | null>(null);
  const [unsubPending, setUnsubPending] = useState(false);

  async function handleSubscribe(templateId: string) {
    setLoadingId(templateId);
    try {
      const res = await fetch("/api/curriculum/manage/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateId }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        toast.error((body as { error?: string })?.error ?? "Failed to subscribe.");
        return;
      }
      const body = await res.json();
      const subscribedAt = body.data?.subscribedAt ?? new Date().toISOString();
      setEntries((prev) =>
        prev.map((e) => e.templateId === templateId ? { ...e, isSubscribed: true, subscribedAt } : e),
      );
      playSuccess();
      toast.success("Subscribed.");
    } catch {
      toast.error("Network error.");
    } finally {
      setLoadingId(null);
    }
  }

  async function handleUnsubscribeConfirm() {
    if (!unsubTarget) return;
    setUnsubPending(true);
    try {
      const res = await fetch("/api/curriculum/manage/subscriptions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateId: unsubTarget.templateId }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        toast.error((body as { error?: string })?.error ?? "Failed to unsubscribe.");
        return;
      }
      setEntries((prev) =>
        prev.map((e) => e.templateId === unsubTarget.templateId ? { ...e, isSubscribed: false, subscribedAt: null } : e),
      );
      playError();
      toast.success("Unsubscribed.");
      setUnsubTarget(null);
    } catch {
      toast.error("Network error.");
    } finally {
      setUnsubPending(false);
    }
  }

  return (
    <div className="space-y-6">
      <StaffPageHeader
        breadcrumbs={manageTrail("Curriculum Library")}
        title="Curriculum Library"
        description="Subscribe to curriculum templates so teachers can assign them to classes."
      />

      {visibleEntries.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border p-12 text-center">
          <Library className="size-10 text-muted-foreground mb-4" />
          <h2 className="text-lg font-semibold text-foreground">
            {tab === "subscribed" ? "No subscribed templates" : "No templates available"}
          </h2>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            {tab === "subscribed"
              ? "Subscribe to a template from the Available tab to see it here."
              : "There are no published curriculum templates at this time."}
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-white shadow-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Template</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground hidden sm:table-cell">Model</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground hidden md:table-cell">Weeks</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground hidden md:table-cell">Grades</th>
                <th className="text-center px-4 py-3 font-medium text-muted-foreground hidden md:table-cell">Classes Using</th>
                <th className="text-right px-4 py-3 font-medium text-muted-foreground">Action</th>
              </tr>
            </thead>
            <tbody>
              {visibleEntries.map((entry) => (
                <tr key={entry.templateId} className="border-b border-border last:border-b-0">
                  <td className="px-4 py-3">
                    <p className="font-medium text-foreground">{entry.templateName}</p>
                    {entry.description ? (
                      <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">{entry.description}</p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden sm:table-cell">
                    {MODEL_TYPE_LABELS[entry.modelType] ?? entry.modelType}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">{entry.totalWeeks}</td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">
                    {entry.availableGrades.length > 0
                      ? entry.availableGrades.map((g) => `G${g}`).join(", ")
                      : <span className="text-amber-500">None</span>}
                  </td>
                  <td className="px-4 py-3 text-center text-muted-foreground hidden md:table-cell">{entry.classCount}</td>
                  <td className="px-4 py-3 text-right">
                    {entry.isSubscribed ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => setUnsubTarget(entry)}
                        disabled={loadingId === entry.templateId || unsubPending}
                      >
                        <X className="mr-1.5 size-3.5" />
                        Unsubscribe
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleSubscribe(entry.templateId)}
                        disabled={loadingId === entry.templateId}
                      >
                        <Check className="mr-1.5 size-3.5" />
                        Subscribe
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {unsubTarget ? (
        <UnsubscribeConfirmDialog
          open={!!unsubTarget}
          onOpenChange={(open) => { if (!open) setUnsubTarget(null); }}
          templateName={unsubTarget.templateName}
          classCount={unsubTarget.classCount}
          onConfirm={handleUnsubscribeConfirm}
          pending={unsubPending}
        />
      ) : null}
    </div>
  );
}
