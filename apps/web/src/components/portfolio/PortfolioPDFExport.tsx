"use client";

import * as React from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button, Spinner } from "@instructure/ui";

import type { StudentPortfolio, PortfolioItem } from "@/lib/portfolio/types";

interface PortfolioPDFExportProps {
  portfolio: StudentPortfolio;
  items: PortfolioItem[];
}

export function PortfolioPDFExport({ portfolio, items }: PortfolioPDFExportProps) {
  const [isExporting, setIsExporting] = React.useState(false);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const displayName = portfolio.studentName || portfolio.studentEmail || "Student";
      const safeName = displayName.replace(/[^a-zA-Z0-9\s-]/g, "").replace(/\s+/g, "-");

      const res = await fetch("/api/portfolio/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentName: portfolio.studentName,
          studentEmail: portfolio.studentEmail,
          items: items.map((item) => ({
            id: item.id,
            itemType: item.itemType,
            title: item.title,
            description: item.description ?? null,
            featured: item.featured,
            sourceScore: item.sourceScore ?? null,
            previewSnippet: item.previewSnippet ?? null,
          })),
          fileName: `${safeName}-Portfolio.pdf`,
        }),
      });

      if (!res.ok) throw new Error("Export failed");

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${safeName}-Portfolio.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
      toast.success("Portfolio PDF downloaded");
    } catch {
      toast.error("Could not export PDF. Please try again.");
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
          <Spinner size="x-small" renderTitle="Exporting" />
        ) : (
          <Download className="h-4 w-4" />
        )
      }
    >
      Export PDF
    </Button>
  );
}
