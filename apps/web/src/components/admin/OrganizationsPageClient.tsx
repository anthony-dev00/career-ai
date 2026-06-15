"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { SlidersHorizontal, X } from "lucide-react";

import { adminApi } from "@/lib/admin/api/client";
import { adminQueryKeys } from "@/lib/admin/api/query-keys";
import { buildOrganizationListSearchParams } from "@/lib/admin/api/url-state";
import type { AdminOrganizationsResponse } from "@/lib/admin/api/schemas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/empty";
import { FieldDescription, FieldLabel } from "@/components/ui/field";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AdminPage,
  AdminPageHeader,
  AdminPageSection,
} from "@/components/admin/layout/AdminPage";

const DEFAULT_SORT_BY = "createdAt";
const DEFAULT_SORT_DIR = "desc";
const DEFAULT_PAGE_SIZE = 20;

type SortBy = "name" | "createdAt" | "updatedAt" | "tokensMonthly";
type SortDir = "asc" | "desc";

function organizationsFiltersPanel(input: {
  idPrefix: string;
  search: string;
  pageSize: number;
  sortBy: SortBy;
  sortDir: SortDir;
  setSearch: (value: string) => void;
  setPageSize: (value: number) => void;
  setSortBy: (value: SortBy) => void;
  setSortDir: (value: SortDir) => void;
  resetFilters: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <FieldLabel htmlFor={`${input.idPrefix}-org-search`}>Search</FieldLabel>
        <Input
          id={`${input.idPrefix}-org-search`}
          value={input.search}
          onChange={(event) => input.setSearch(event.target.value)}
          placeholder="Search name or slug"
        />
        <FieldDescription>Visible, plain-language filtering.</FieldDescription>
      </div>

      <div className="space-y-2">
        <FieldLabel htmlFor={`${input.idPrefix}-org-sort-by`}>Sort by</FieldLabel>
        <NativeSelect
          id={`${input.idPrefix}-org-sort-by`}
          value={input.sortBy}
          onChange={(event) => input.setSortBy(event.target.value as SortBy)}
        >
          <option value="createdAt">Created date</option>
          <option value="updatedAt">Updated date</option>
          <option value="name">Name</option>
          <option value="tokensMonthly">Monthly tokens</option>
        </NativeSelect>
      </div>

      <div className="space-y-2">
        <FieldLabel htmlFor={`${input.idPrefix}-org-sort-dir`}>Direction</FieldLabel>
        <NativeSelect
          id={`${input.idPrefix}-org-sort-dir`}
          value={input.sortDir}
          onChange={(event) => input.setSortDir(event.target.value as SortDir)}
        >
          <option value="desc">Descending</option>
          <option value="asc">Ascending</option>
        </NativeSelect>
      </div>

      <div className="space-y-2">
        <FieldLabel htmlFor={`${input.idPrefix}-org-page-size`}>Rows per page</FieldLabel>
        <NativeSelect
          id={`${input.idPrefix}-org-page-size`}
          value={String(input.pageSize)}
          onChange={(event) => input.setPageSize(Number(event.target.value))}
        >
          <option value="10">10</option>
          <option value="20">20</option>
          <option value="50">50</option>
        </NativeSelect>
      </div>

      <Separator />

      <Button type="button" variant="outline" className="w-full" onClick={input.resetFilters}>
        Reset filters
      </Button>
    </div>
  );
}

export function OrganizationsPageClient({
  initialData,
}: {
  initialData: AdminOrganizationsResponse;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const lastUrlRef = useRef<string | null>(null);

  const [search, setSearch] = useState(initialData.filters.search ?? "");
  const [page, setPage] = useState(initialData.meta.page);
  const [pageSize, setPageSize] = useState(initialData.meta.pageSize);
  const [sortBy, setSortBy] = useState<SortBy>(initialData.filters.sortBy);
  const [sortDir, setSortDir] = useState<SortDir>(initialData.filters.sortDir);

  const params = useMemo(
    () => ({ search, page, pageSize, sortBy, sortDir }),
    [search, page, pageSize, sortBy, sortDir],
  );

  const organizationsQuery = useQuery({
    queryKey: adminQueryKeys.organizations.list(params),
    queryFn: () => adminApi.organizations(buildOrganizationListSearchParams(params)),
    initialData,
    staleTime: 60_000,
  });

  useEffect(() => {
    const query = buildOrganizationListSearchParams({
      search,
      page,
      pageSize,
      sortBy,
      sortDir,
    }).toString();
    const nextUrl = query ? `${pathname}?${query}` : pathname;
    if (nextUrl === lastUrlRef.current) return;
    lastUrlRef.current = nextUrl;
    router.replace(nextUrl, { scroll: false });
  }, [pathname, router, search, page, pageSize, sortBy, sortDir]);

  const data = organizationsQuery.data;
  const hasSearch = Boolean(search.trim());

  const resetFilters = () => {
    setSearch("");
    setPage(1);
    setPageSize(DEFAULT_PAGE_SIZE);
    setSortBy(DEFAULT_SORT_BY);
    setSortDir(DEFAULT_SORT_DIR);
  };

  return (
    <AdminPage>
      <AdminPageHeader
        title="Organizations"
        description="Manage token allotments and access."
        actions={
          <>
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="outline" className="lg:hidden">
                  <SlidersHorizontal className="mr-2 size-4" />
                  Filters
                </Button>
              </SheetTrigger>
              <SheetContent side="left">
                <SheetHeader>
                  <SheetTitle>Filters</SheetTitle>
                  <SheetDescription>
                    Same visible filter groups as desktop.
                  </SheetDescription>
                </SheetHeader>
                <div className="px-4 pb-4">
                  {organizationsFiltersPanel({
                    idPrefix: "mobile",
                    search,
                    pageSize,
                    sortBy,
                    sortDir,
                    setSearch: (value) => {
                      setSearch(value);
                      setPage(1);
                    },
                    setPageSize: (value) => {
                      setPageSize(value);
                      setPage(1);
                    },
                    setSortBy,
                    setSortDir,
                    resetFilters,
                  })}
                </div>
              </SheetContent>
            </Sheet>
            <Button asChild>
              <Link href="/admin/organizations/new">+ New organization</Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="hidden lg:sticky lg:top-6 lg:block lg:h-fit">
          <AdminPageSection title="Filters">
            {organizationsFiltersPanel({
              idPrefix: "desktop",
              search,
              pageSize,
              sortBy,
              sortDir,
              setSearch: (value) => {
                setSearch(value);
                setPage(1);
              },
              setPageSize: (value) => {
                setPageSize(value);
                setPage(1);
              },
              setSortBy,
              setSortDir,
              resetFilters,
            })}
          </AdminPageSection>
        </aside>

        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
          {hasSearch ? (
            <Badge variant="secondary" className="gap-1">
              Search: {search.trim()}
              <button
                aria-label="Clear search filter"
                onClick={() => {
                  setSearch("");
                  setPage(1);
                }}
              >
                <X className="size-3" />
              </button>
            </Badge>
          ) : null}

          {sortBy !== DEFAULT_SORT_BY ? (
            <Badge variant="outline" className="gap-1">
              Sort by: {sortBy}
              <button
                aria-label="Reset sort by"
                onClick={() => setSortBy(DEFAULT_SORT_BY)}
              >
                <X className="size-3" />
              </button>
            </Badge>
          ) : null}

          {sortDir !== DEFAULT_SORT_DIR ? (
            <Badge variant="outline" className="gap-1">
              {sortDir === "asc" ? "Ascending" : "Descending"}
              <button
                aria-label="Reset sort direction"
                onClick={() => setSortDir(DEFAULT_SORT_DIR)}
              >
                <X className="size-3" />
              </button>
            </Badge>
          ) : null}

          {pageSize !== DEFAULT_PAGE_SIZE ? (
            <Badge variant="outline" className="gap-1">
              Rows: {pageSize}
              <button aria-label="Reset page size" onClick={() => setPageSize(DEFAULT_PAGE_SIZE)}>
                <X className="size-3" />
              </button>
            </Badge>
          ) : null}

          <Badge variant="outline">{data.meta.total} total</Badge>
        </div>

        <AdminPageSection contentClassName="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Monthly tokens</TableHead>
                <TableHead>Start</TableHead>
                <TableHead>End</TableHead>
                <TableHead>Members</TableHead>
                <TableHead>Invites</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.organizations.map((organization) => (
                <TableRow key={organization.id}>
                  <TableCell className="font-medium">{organization.name}</TableCell>
                  <TableCell>{organization.tokensMonthly}</TableCell>
                  <TableCell>{organization.tokenStartDate.slice(0, 10)}</TableCell>
                  <TableCell>{organization.tokenEndDate?.slice(0, 10) ?? "-"}</TableCell>
                  <TableCell>{organization.membersCount}</TableCell>
                  <TableCell>{organization.invitesCount}</TableCell>
                  <TableCell className="text-right">
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/admin/organizations/${organization.id}`}>Manage</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {data.organizations.length === 0 ? <Empty>No organizations match your filters.</Empty> : null}
        </AdminPageSection>

        <Pagination>
          <PaginationInfo>
            Page {data.meta.page} of {Math.max(1, data.meta.totalPages)}
          </PaginationInfo>
          <PaginationActions>
            <PaginationButton
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              disabled={data.meta.page <= 1}
            >
              Previous
            </PaginationButton>
            <PaginationButton
              onClick={() =>
                setPage((value) =>
                  Math.min(Math.max(1, data.meta.totalPages), value + 1),
                )
              }
              disabled={data.meta.page >= Math.max(1, data.meta.totalPages)}
            >
              Next
            </PaginationButton>
          </PaginationActions>
        </Pagination>
      </section>
      </div>
    </AdminPage>
  );
}
