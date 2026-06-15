"use client";

import { useMemo } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { ArrowLeftRight, GitCompare } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DiffPanel } from "@/components/curriculum/admin-docs/diff-panel";
import type { VersionRow } from "./types";

interface DocDiffTabProps {
  versions: VersionRow[];
  fromVersionId?: string;
  toVersionId?: string;
  fromText: string | null;
  toText: string | null;
}

/**
 * GitHub Compare-style page. From/To version picker, swap, server-side
 * materialized text diff with line-level ± gutters.
 */
export function DocDiffTab({
  versions,
  fromVersionId,
  toVersionId,
  fromText,
  toText,
}: DocDiffTabProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const fromVersion = versions.find((v) => v.id === fromVersionId);
  const toVersion = versions.find((v) => v.id === toVersionId);

  const setParam = (key: "from" | "to", value: string | undefined) => {
    const sp = new URLSearchParams(searchParams.toString());
    if (value) sp.set(key, value);
    else sp.delete(key);
    sp.set("tab", "compare");
    router.replace(`${pathname}?${sp.toString()}`, { scroll: false });
  };

  const swap = () => {
    if (!fromVersionId || !toVersionId) return;
    const sp = new URLSearchParams(searchParams.toString());
    sp.set("from", toVersionId);
    sp.set("to", fromVersionId);
    sp.set("tab", "compare");
    router.replace(`${pathname}?${sp.toString()}`, { scroll: false });
  };

  const diffReady =
    fromVersion && toVersion && fromText !== null && toText !== null;

  const versionOptions = useMemo(
    () =>
      versions.map((v) => ({
        value: v.id,
        label: `${v.name} · ${v.createdAt.slice(0, 19).replace("T", " ")}`,
      })),
    [versions],
  );

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-end gap-3 border-b bg-card/40 px-6 py-4">
        <div className="flex min-w-[240px] flex-1 flex-col gap-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Base · From
          </span>
          <Select
            value={fromVersionId ?? ""}
            onValueChange={(v) => setParam("from", v || undefined)}
          >
            <SelectTrigger className="h-9 text-sm">
              <SelectValue placeholder="— choose a version —" />
            </SelectTrigger>
            <SelectContent>
              {versionOptions.map((o) => (
                <SelectItem key={o.value} value={o.value} className="text-sm">
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={swap}
          disabled={!fromVersion || !toVersion}
          title="Swap from/to"
          className="mb-0 h-9 w-9 shrink-0"
        >
          <ArrowLeftRight className="h-4 w-4" />
        </Button>

        <div className="flex min-w-[240px] flex-1 flex-col gap-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Compare · To
          </span>
          <Select
            value={toVersionId ?? ""}
            onValueChange={(v) => setParam("to", v || undefined)}
          >
            <SelectTrigger className="h-9 text-sm">
              <SelectValue placeholder="— choose a version —" />
            </SelectTrigger>
            <SelectContent>
              {versionOptions.map((o) => (
                <SelectItem key={o.value} value={o.value} className="text-sm">
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex-1 overflow-auto px-6 py-5">
        {diffReady ? (
          <DiffPanel
            fromText={fromText}
            toText={toText}
            fromLabel={fromVersion!.name}
            toLabel={toVersion!.name}
          />
        ) : (
          <div className="grid h-full place-items-center text-center">
            <div className="max-w-md space-y-3">
              <GitCompare className="mx-auto h-10 w-10 text-muted-foreground/70" />
              <h3 className="text-base font-semibold text-foreground">
                Pick two versions to compare
              </h3>
              <p className="text-sm text-muted-foreground">
                Choose a base (From) and a target (To). Line-level diffs are
                computed against the materialized Plate tree of each tagged
                version.
              </p>
              <p className="text-sm text-muted-foreground">
                Tip: click any version row in the sidebar to pin it as
                <span className="mx-1 inline-flex items-center rounded bg-amber-50 px-1 font-medium text-amber-900">
                  From
                </span>
                or
                <span className="mx-1 inline-flex items-center rounded bg-blue-50 px-1 font-medium text-blue-900">
                  To
                </span>
                in one click.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
