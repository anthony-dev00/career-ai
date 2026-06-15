"use client";

import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ExternalLink } from "lucide-react";

import { Button } from "@/components/ui/button";
import { TeksCoveragePanel } from "@/components/curriculum/teacher/TeksCoveragePanel";
import { useReportsContext } from "./ReportsContext";

function defaultDateRange() {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 30);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return { from: fmt(from), to: fmt(to) };
}

export function TeksReportClient() {
  const { classes } = useReportsContext();
  const searchParams = useSearchParams();

  const defaults = defaultDateRange();
  const classId = searchParams?.get("classId") ?? (classes[0]?.id ?? "");
  const from = searchParams?.get("from") ?? defaults.from;
  const to = searchParams?.get("to") ?? defaults.to;

  const selected = classes.find((c) => c.id === classId);

  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-base font-semibold text-foreground">TEKS coverage</h2>
        <Button variant="link" className="h-auto p-0 text-primary" asChild>
          <Link href={`/curriculum/manage/classes/${classId}#teks`}>
            Open detailed view on class dashboard
            <ExternalLink className="ml-1 inline size-3" />
          </Link>
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Lesson completion counts use the same From / To dates as the reports above.
      </p>
      <TeksCoveragePanel
        classId={classId}
        units={selected?.units?.length ? selected.units : undefined}
        lessonActivityFrom={from}
        lessonActivityTo={to}
      />
    </section>
  );
}
