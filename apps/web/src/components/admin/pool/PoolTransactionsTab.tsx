"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { Empty } from "@/components/ui/empty";
import {
  Pagination,
  PaginationActions,
  PaginationButton,
  PaginationInfo,
} from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { adminQueryKeys } from "@/lib/admin/api/query-keys";

type Transaction = {
  id: string;
  type: "DEBIT" | "ADJUST" | "TOP_UP" | "REFUND" | "CREDIT";
  feature: string;
  amount: number;
  description: string | null;
  poolSnapshot: number | null;
  metadata: unknown;
  createdAt: string;
  member: {
    user: { name: string | null; email: string | null } | null;
  } | null;
};

type TransactionsResponse = {
  transactions: Transaction[];
  meta: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
};

const TYPE_STYLES: Record<string, string> = {
  DEBIT: "bg-secondary/30 text-muted-foreground",
  ADJUST: "bg-primary/10 text-primary",
  TOP_UP: "bg-emerald-100 text-emerald-700",
  REFUND: "bg-amber-100 text-amber-700",
  CREDIT: "bg-secondary/30 text-muted-foreground",
};

const TYPE_LABELS: Record<string, string> = {
  DEBIT: "Debit",
  ADJUST: "Adjust",
  TOP_UP: "Top Up",
  REFUND: "Refund",
  CREDIT: "Credit",
};

const ALL_TYPES = "all";

interface PoolTransactionsTabProps {
  orgId: string;
}

export function PoolTransactionsTab({ orgId }: PoolTransactionsTabProps) {
  const [page, setPage] = useState(1);
  const [typeFilter, setTypeFilter] = useState<string>(ALL_TYPES);

  const query = useQuery<TransactionsResponse>({
    queryKey: adminQueryKeys.organizations.pool.transactions(orgId, {
      page,
      pageSize: 20,
      type: typeFilter,
    }),
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "20",
      });
      if (typeFilter !== ALL_TYPES) {
        params.set("type", typeFilter);
      }
      const res = await fetch(
        `/api/admin/organizations/${orgId}/pool/transactions?${params.toString()}`,
      );
      if (!res.ok) throw new Error("Failed to load transactions.");
      return res.json() as Promise<TransactionsResponse>;
    },
    staleTime: 30_000,
  });

  function handleTypeChange(value: string) {
    setTypeFilter(value);
    setPage(1);
  }

  if (query.isPending) {
    return (
      <div className="space-y-3 pt-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-9 w-40" />
        </div>
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (query.isError) {
    return (
      <p className="pt-4 text-sm text-muted-foreground">
        Unable to load transactions.
      </p>
    );
  }

  const { transactions, meta } = query.data;

  return (
    <div className="space-y-4 pt-4">
      {/* Filters */}
      <div className="flex items-center gap-3">
        <Select value={typeFilter} onValueChange={handleTypeChange}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="All types" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_TYPES}>All types</SelectItem>
            <SelectItem value="DEBIT">Debit</SelectItem>
            <SelectItem value="ADJUST">Adjust</SelectItem>
            <SelectItem value="TOP_UP">Top Up</SelectItem>
            <SelectItem value="REFUND">Refund</SelectItem>
            <SelectItem value="CREDIT">Credit</SelectItem>
          </SelectContent>
        </Select>
        <p className="text-sm text-muted-foreground">
          {meta.total.toLocaleString()} transaction{meta.total !== 1 ? "s" : ""}
        </p>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-border bg-white shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Member</TableHead>
              <TableHead>Feature</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead>Description</TableHead>
              <TableHead className="text-right">Balance After</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {transactions.map((tx) => {
              const isPositive = tx.amount > 0;
              const memberName =
                tx.member?.user?.name ?? tx.member?.user?.email ?? null;
              const memberEmail =
                tx.member?.user?.name && tx.member?.user?.email
                  ? tx.member.user.email
                  : null;

              return (
                <TableRow key={tx.id}>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {new Date(tx.createdAt).toLocaleDateString(undefined, {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </TableCell>
                  <TableCell>
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${TYPE_STYLES[tx.type] ?? "bg-secondary/30 text-muted-foreground"}`}
                    >
                      {TYPE_LABELS[tx.type] ?? tx.type}
                    </span>
                  </TableCell>
                  <TableCell>
                    {memberName ? (
                      <div>
                        <p className="font-medium text-foreground">{memberName}</p>
                        {memberEmail ? (
                          <p className="text-xs text-muted-foreground">{memberEmail}</p>
                        ) : null}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {tx.feature}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <span
                      className={
                        isPositive
                          ? "font-medium text-emerald-600"
                          : "font-medium text-destructive"
                      }
                    >
                      {isPositive ? "+" : ""}
                      {tx.amount.toLocaleString()}
                    </span>
                  </TableCell>
                  <TableCell className="max-w-xs truncate text-sm text-muted-foreground">
                    {tx.description ?? <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-sm text-muted-foreground">
                    {tx.poolSnapshot != null ? tx.poolSnapshot.toLocaleString() : "—"}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {transactions.length === 0 ? (
          <Empty>No transactions found.</Empty>
        ) : null}
      </div>

      {/* Pagination */}
      <Pagination>
        <PaginationInfo>
          Page {meta.page} of {Math.max(1, meta.totalPages)}
        </PaginationInfo>
        <PaginationActions>
          <PaginationButton
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={meta.page <= 1}
          >
            Previous
          </PaginationButton>
          <PaginationButton
            onClick={() => setPage((p) => Math.min(Math.max(1, meta.totalPages), p + 1))}
            disabled={meta.page >= Math.max(1, meta.totalPages)}
          >
            Next
          </PaginationButton>
        </PaginationActions>
      </Pagination>
    </div>
  );
}
