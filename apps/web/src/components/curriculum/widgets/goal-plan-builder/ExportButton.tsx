"use client";

import * as React from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@instructure/ui";
import type { GoalPlan } from "@thorneai/types/curriculum";

interface ExportButtonProps {
  plan: GoalPlan;
  classId: string;
  lessonId: string;
}

export function ExportButton({ plan, classId, lessonId }: ExportButtonProps) {
  const [isExporting, setIsExporting] = React.useState(false);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const res = await fetch(
        `/api/curriculum/classes/${classId}/lessons/${lessonId}/goal-plan/pdf`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ plan }),
        },
      );

      if (!res.ok) {
        const errJson = await res.json().catch(() => null) as {
          error?: string;
        } | null;
        const msg = errJson?.error;
        if (res.status === 503 && msg) {
          throw new Error(msg);
        }
        if (res.status === 403) {
          throw new Error("You do not have access to export this plan.");
        }
        throw new Error(msg || "Export failed");
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${plan.title.replace(/\s+/g, "-").toLowerCase()}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("PDF downloaded");
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "Could not export PDF. Please try again.";
      toast.error(message);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Button
      color="secondary"
      size="small"
      onClick={handleExport}
      interaction={isExporting ? "disabled" : "enabled"}
      renderIcon={
        isExporting ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Download className="h-3.5 w-3.5" />
        )
      }
    >
      Export PDF
    </Button>
  );
}
