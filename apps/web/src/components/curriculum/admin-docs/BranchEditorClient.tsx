"use client";

import { useCallback, useState } from "react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CurriculumDocEditorShell } from "@/components/curriculum/editor-page/CurriculumDocEditorShell";

interface BranchEditorClientProps {
  docId: string;
  branchId: string;
  branchName: string;
  initialContent: unknown[];
  forkedFromVersionName?: string | null;
}

export function BranchEditorClient({
  docId,
  branchId,
  branchName,
  initialContent,
  forkedFromVersionName,
}: BranchEditorClientProps) {
  const [summary, setSummary] = useState("");

  // Branch PATCH accepts { instructionContent, summary } — the summary
  // lands on the resulting CurriculumDocUpdate row for audit history.
  const buildSavePayload = useCallback(
    (content: unknown[]) => ({
      instructionContent: content,
      summary: summary.trim() || undefined,
    }),
    [summary],
  );

  const headerSlot = (
    <div className="space-y-2 rounded-xl border border-border bg-card p-5 shadow-sm">
      <Label htmlFor="branch-change-note">Change note</Label>
      <p className="text-xs text-muted-foreground">
        Stored on the branch update for audit history. Leave blank for the
        default summary.
      </p>
      <Textarea
        id="branch-change-note"
        value={summary}
        onChange={(e) => setSummary(e.target.value)}
        rows={2}
        className="resize-none"
        placeholder="Explain what changed in this branch edit…"
      />
    </div>
  );

  return (
    <CurriculumDocEditorShell
      target={{ kind: "branch", docId, branchId }}
      metadata={{
        title: `Branch · ${branchName}`,
        subtitle: forkedFromVersionName
          ? `forked from ${forkedFromVersionName}`
          : `branch ${branchId}`,
        back: {
          label: "Back to inspector",
          href: `/admin/curriculum/docs/${docId}`,
        },
      }}
      initialContent={initialContent}
      headerSlot={headerSlot}
      buildSavePayload={buildSavePayload}
      aiEdit={{ target: { kind: "branch", docId, branchId } }}
    />
  );
}
