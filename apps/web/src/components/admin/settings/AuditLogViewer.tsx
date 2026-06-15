"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { SlidersHorizontal } from "lucide-react";

import { adminApi } from "@/lib/admin/api/client";
import { adminQueryKeys } from "@/lib/admin/api/query-keys";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty } from "@/components/ui/empty";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  Pagination,
  PaginationActions,
  PaginationButton,
  PaginationInfo,
} from "@/components/ui/pagination";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import type { AuditLogViewerProps } from "./types";

const PAGE_SIZE_OPTIONS = ["10", "20", "50"] as const;
const DEFAULT_PAGE_SIZE = 20;

function auditFiltersPanel(input: {
  idPrefix: string;
  action: string;
  orgId: string;
  startDate: string;
  endDate: string;
  pageSize: number;
  setAction: (v: string) => void;
  setOrgId: (v: string) => void;
  setStartDate: (v: string) => void;
  setEndDate: (v: string) => void;
  setPageSize: (v: number) => void;
  resetFilters: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <FieldLabel htmlFor={`${input.idPrefix}-al-action`}>Action</FieldLabel>
        <Input
          id={`${input.idPrefix}-al-action`}
          value={input.action}
          onChange={(e) => input.setAction(e.target.value)}
          placeholder="e.g. admin_role_changed"
        />
      </div>

      <div className="space-y-2">
        <FieldLabel htmlFor={`${input.idPrefix}-al-org`}>Organization ID</FieldLabel>
        <Input
          id={`${input.idPrefix}-al-org`}
          value={input.orgId}
          onChange={(e) => input.setOrgId(e.target.value)}
          placeholder="Paste an org ID"
        />
      </div>

      <div className="space-y-2">
        <FieldLabel htmlFor={`${input.idPrefix}-al-start`}>From</FieldLabel>
        <Input
          id={`${input.idPrefix}-al-start`}
          type="date"
          value={input.startDate}
          onChange={(e) => input.setStartDate(e.target.value)}
        />
      </div>

      <div className="space-y-2">
        <FieldLabel htmlFor={`${input.idPrefix}-al-end`}>To</FieldLabel>
        <Input
          id={`${input.idPrefix}-al-end`}
          type="date"
          value={input.endDate}
          onChange={(e) => input.setEndDate(e.target.value)}
        />
      </div>

      <div className="space-y-2">
        <FieldLabel htmlFor={`${input.idPrefix}-al-page-size`}>Rows per page</FieldLabel>
        <NativeSelect
          id={`${input.idPrefix}-al-page-size`}
          value={String(input.pageSize)}
          onChange={(e) => input.setPageSize(Number(e.target.value))}
        >
          {PAGE_SIZE_OPTIONS.map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </NativeSelect>
      </div>

      <Separator />

      <Button type="button" variant="outline" className="w-full" onClick={input.resetFilters}>
        Reset filters
      </Button>
    </div>
  );
}

export function AuditLogViewer({ adminId: filterAdminId }: AuditLogViewerProps) {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState("");
  const [orgId, setOrgId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  function resetFilters() {
    setAction("");
    setOrgId("");
    setStartDate("");
    setEndDate("");
    setPageSize(DEFAULT_PAGE_SIZE);
    setPage(1);
  }

  const params = {
    page,
    pageSize,
    ...(filterAdminId ? { adminId: filterAdminId } : {}),
    ...(action.trim() ? { action: action.trim() } : {}),
    ...(orgId.trim() ? { organizationId: orgId.trim() } : {}),
    ...(startDate ? { startDate: new Date(startDate).toISOString() } : {}),
    ...(endDate ? { endDate: new Date(endDate + "T23:59:59Z").toISOString() } : {}),
  };

  const query = useQuery({
    queryKey: adminQueryKeys.auditLogs.list(params),
    queryFn: () => {
      const sp = new URLSearchParams();
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined) sp.set(k, String(v));
      }
      return adminApi.auditLogs(sp);
    },
    staleTime: 30_000,
  });

  const logs = query.data?.data ?? [];
  const meta = query.data?.meta;

  const filterProps = {
    action,
    orgId,
    startDate,
    endDate,
    pageSize,
    setAction: (v: string) => { setAction(v); setPage(1); },
    setOrgId: (v: string) => { setOrgId(v); setPage(1); },
    setStartDate: (v: string) => { setStartDate(v); setPage(1); },
    setEndDate: (v: string) => { setEndDate(v); setPage(1); },
    setPageSize: (v: number) => { setPageSize(v); setPage(1); },
    resetFilters,
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
      <aside className="hidden space-y-4 lg:sticky lg:top-6 lg:block lg:h-fit">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Filters</CardTitle>
          </CardHeader>
          <CardContent>
            {auditFiltersPanel({ idPrefix: "desktop", ...filterProps })}
          </CardContent>
        </Card>
      </aside>

      <section className="min-w-0 space-y-4 overflow-hidden">
        <div className="flex items-center justify-end lg:hidden">
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" size="sm">
                <SlidersHorizontal className="mr-2 size-4" />
                Filters
              </Button>
            </SheetTrigger>
            <SheetContent side="left">
              <SheetHeader>
                <SheetTitle>Filters</SheetTitle>
                <SheetDescription>Filter audit log entries.</SheetDescription>
              </SheetHeader>
              <div className="px-4 pb-4">
                {auditFiltersPanel({ idPrefix: "mobile", ...filterProps })}
              </div>
            </SheetContent>
          </Sheet>
        </div>

        {query.isPending ? (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : query.isError ? (
          <p className="py-6 text-center text-sm text-destructive">
            Failed to load audit log. Please refresh and try again.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-lg border bg-background">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Time</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Admin</TableHead>
                    <TableHead>Target</TableHead>
                    <TableHead>Org</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {format(new Date(log.createdAt), "MMM d, yyyy HH:mm")}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{log.action}</TableCell>
                      <TableCell className="text-xs">
                        <div className="flex flex-col gap-0.5">
                          {log.adminLabel && <span>{log.adminLabel}</span>}
                          <span className="font-mono text-muted-foreground">{log.adminId}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        {log.target ? (
                          <div className="flex flex-col gap-0.5">
                            {log.targetLabel && <span>{log.targetLabel}</span>}
                            <span className="font-mono text-muted-foreground">{log.target}</span>
                          </div>
                        ) : "—"}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {log.organizationId ? `${log.organizationId.slice(0, 8)}…` : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {logs.length === 0 && (
                <Empty>No events match the current filters.</Empty>
              )}
            </div>

            {meta && (
              <Pagination>
                <PaginationInfo>
                  Page {meta.page} of {Math.max(1, meta.totalPages)}
                </PaginationInfo>
                <PaginationActions>
                  <PaginationButton
                    disabled={meta.page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Previous
                  </PaginationButton>
                  <PaginationButton
                    disabled={meta.page >= meta.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </PaginationButton>
                </PaginationActions>
              </Pagination>
            )}
          </>
        )}
      </section>
    </div>
  );
}
