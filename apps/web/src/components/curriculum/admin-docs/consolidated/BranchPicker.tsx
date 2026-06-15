"use client";

import Link from "next/link";
import { Check, GitBranch, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { RegenBranchDialog } from "@/components/curriculum/admin-docs/regen-branch-dialog";
import type { BranchRow } from "./types";

interface BranchPickerProps {
  docId: string;
  branches: BranchRow[];
}

/**
 * GitHub-style branch dropdown. The consolidated viewer only ever lives
 * on `main`; branch editing happens on a separate page (BranchEditor),
 * so there is no "active branch ≠ main" state for this component to
 * represent. The dropdown links *out* to that editor instead.
 */
export function BranchPicker({
  docId,
  branches,
}: BranchPickerProps) {
  const activeName = "main";
  const activeBranch: string | null = null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <GitBranch className="h-4 w-4 text-muted-foreground" />
          <span className="font-mono text-sm">{activeName}</span>
          <Badge
            variant="secondary"
            className="h-5 px-1.5 text-[11px] font-normal text-muted-foreground"
          >
            {branches.length} open
          </Badge>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
          Switch branch
        </DropdownMenuLabel>
        <DropdownMenuItem asChild>
          <Link
            href={`/admin/curriculum/docs/${docId}`}
            className="flex items-center gap-2"
          >
            <GitBranch className="h-4 w-4 text-muted-foreground" />
            <span className="font-mono text-sm">main</span>
            {!activeBranch ? (
              <Check className="ml-auto h-4 w-4 text-primary" />
            ) : null}
          </Link>
        </DropdownMenuItem>
        {branches.length > 0 ? (
          <>
            <DropdownMenuSeparator />
            {branches.map((b) => (
              <DropdownMenuItem key={b.id} asChild>
                <Link
                  href={`/admin/curriculum/docs/${docId}/branches/${b.id}`}
                  className="flex items-center gap-2"
                >
                  <GitBranch className="h-4 w-4 text-emerald-600" />
                  <span className="truncate font-mono text-sm">{b.name}</span>
                  {b.id === activeBranch ? (
                    <Check className="ml-auto h-4 w-4 text-primary" />
                  ) : null}
                </Link>
              </DropdownMenuItem>
            ))}
          </>
        ) : null}
        <DropdownMenuSeparator />
        <div className="px-2 py-1">
          <RegenBranchDialog docId={docId} />
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// Re-export so the icon button reads naturally when this picker is unused.
export const NewBranchHint = Plus;
