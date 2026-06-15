"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { SlidersHorizontal } from "lucide-react";

import { CAREER_CLUSTER_ROLES } from "@/types/simulations/data";
import { adminApi } from "@/lib/admin/api/client";
import { adminQueryKeys } from "@/lib/admin/api/query-keys";
import {
  buildWorkSimulationCatalogRouteSearchParams,
  buildWorkSimulationCatalogSearchParams,
} from "@/lib/admin/api/url-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AdminPage,
  AdminPageHeader,
} from "@/components/admin/layout/AdminPage";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Empty } from "@/components/ui/empty";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { toast } from "sonner";

type CatalogItem = {
  id: string;
  cluster: string;
  role: string;
  variantIndex: number;
  version: number;
  name: string | null;
  description: string | null;
  goal: string | null;
  sourceModel: string | null;
  generatedAt: string | null;
  updatedAt: string;
  visibilityMode: "ALL_ORGS" | "SELECTED_ORGS";
  organizationIds: string[];
  organizationNames: string[];
};

type OptionsPayload = {
  clusters: string[];
  roles: string[];
  organizations: Array<{ id: string; name: string; slug: string }>;
};

type GenerateRow = {
  key: string;
  cluster: string;
  role: string;
  taskCount: number;
};

const DEFAULT_TASK_COUNT = 3;
const DEFAULT_PAGE_SIZE = 50;

function toggleValue(values: string[], value: string, checked: boolean) {
  if (checked) {
    return values.includes(value) ? values : [...values, value];
  }
  return values.filter((entry) => entry !== value);
}

function buildLibraryFilterPanel(input: {
  idPrefix: string;
  search: string;
  pageSize: number;
  availableRoles: string[];
  selectedClusters: string[];
  selectedRoles: string[];
  initialClusters: string[];
  setSearch: (value: string) => void;
  setPageSize: (value: number) => void;
  setSelectedClusters: Dispatch<SetStateAction<string[]>>;
  setSelectedRoles: Dispatch<SetStateAction<string[]>>;
  setPage: Dispatch<SetStateAction<number>>;
  resetLibraryFilters: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <FieldLabel htmlFor={`${input.idPrefix}-template-search`}>
          Search
        </FieldLabel>
        <Input
          id={`${input.idPrefix}-template-search`}
          value={input.search}
          onChange={(event) => {
            input.setSearch(event.target.value);
            input.setPage(1);
          }}
          placeholder="Search cluster, role, or template"
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <FieldLabel>Clusters</FieldLabel>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                input.setSelectedClusters(input.initialClusters);
                input.setPage(1);
              }}
            >
              All
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                input.setSelectedClusters([]);
                input.setPage(1);
              }}
            >
              Clear
            </Button>
          </div>
        </div>
        <ScrollArea className="h-40 rounded-md border p-2">
          <div className="space-y-2">
            {input.initialClusters.map((cluster) => {
              const checked = input.selectedClusters.includes(cluster);
              return (
                <label
                  key={cluster}
                  className="flex items-center gap-2 rounded px-2 py-1"
                >
                  <Checkbox
                    checked={checked}
                    onCheckedChange={(next) => {
                      input.setSelectedClusters((current) =>
                        toggleValue(current, cluster, next === true),
                      );
                      input.setPage(1);
                    }}
                  />
                  <span>{cluster}</span>
                </label>
              );
            })}
          </div>
        </ScrollArea>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <FieldLabel>Roles</FieldLabel>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                input.setSelectedRoles(input.availableRoles);
                input.setPage(1);
              }}
            >
              All
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                input.setSelectedRoles([]);
                input.setPage(1);
              }}
            >
              Clear
            </Button>
          </div>
        </div>
        <ScrollArea className="h-52 rounded-md border p-2">
          <div className="space-y-2">
            {input.availableRoles.map((role) => {
              const checked = input.selectedRoles.includes(role);
              return (
                <label
                  key={role}
                  className="flex items-center gap-2 rounded px-2 py-1"
                >
                  <Checkbox
                    checked={checked}
                    onCheckedChange={(next) => {
                      input.setSelectedRoles((current) =>
                        toggleValue(current, role, next === true),
                      );
                      input.setPage(1);
                    }}
                  />
                  <span>{role}</span>
                </label>
              );
            })}
          </div>
        </ScrollArea>
      </div>

      <Separator />

      <div className="space-y-2">
        <FieldLabel htmlFor={`${input.idPrefix}-page-size`}>
          Rows per page
        </FieldLabel>
        <Input
          id={`${input.idPrefix}-page-size`}
          type="number"
          min={10}
          max={100}
          value={input.pageSize}
          onChange={(event) => {
            input.setPageSize(
              Math.max(
                10,
                Math.min(100, Number(event.target.value || DEFAULT_PAGE_SIZE)),
              ),
            );
            input.setPage(1);
          }}
        />
      </div>

      <Button
        type="button"
        variant="outline"
        className="w-full"
        onClick={input.resetLibraryFilters}
      >
        Reset filters
      </Button>
    </div>
  );
}

export function WorkSimulationsAdminPageClient({
  initialCatalog,
  initialOptions,
  initialFilters,
  mode,
}: {
  initialCatalog: {
    items: CatalogItem[];
    total: number;
    page: number;
    pageSize: number;
  };
  initialOptions: OptionsPayload;
  initialFilters: {
    search: string;
    clusters: string[];
    roles: string[];
    page: number;
    pageSize: number;
  };
  mode: "library" | "generate";
}) {
  const router = useRouter();
  const lastUrlRef = useRef<string | null>(null);

  const [search, setSearch] = useState(initialFilters.search);
  const [selectedClusters, setSelectedClusters] = useState<string[]>(
    initialFilters.clusters,
  );
  const [selectedRoles, setSelectedRoles] = useState<string[]>(
    initialFilters.roles,
  );
  const [page, setPage] = useState(initialFilters.page);
  const [pageSize, setPageSize] = useState(initialFilters.pageSize);

  const [selectedOrganizations, setSelectedOrganizations] = useState<string[]>(
    initialOptions.organizations.map((organization) => organization.id),
  );
  const [rows, setRows] = useState<GenerateRow[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [deletingTemplateId, setDeletingTemplateId] = useState<string | null>(null);
  const allOrganizationIds = useMemo(
    () => initialOptions.organizations.map((organization) => organization.id),
    [initialOptions.organizations],
  );

  const availableRoles = useMemo(() => {
    const set = new Set<string>();
    selectedClusters.forEach((cluster) => {
      (CAREER_CLUSTER_ROLES[cluster] ?? []).forEach((role) => set.add(role));
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [selectedClusters]);

  useEffect(() => {
    setSelectedRoles((current) =>
      current.filter((role) => availableRoles.includes(role)),
    );
  }, [availableRoles]);

  const params = useMemo(
    () => ({
      search,
      clusters: selectedClusters,
      roles: selectedRoles,
      page,
      pageSize,
    }),
    [search, selectedClusters, selectedRoles, page, pageSize],
  );

  const catalogQuery = useQuery({
    queryKey: adminQueryKeys.workSimulations.catalog({
      search,
      clusters: selectedClusters.join(","),
      roles: selectedRoles.join(","),
      page,
      pageSize,
    }),
    queryFn: () =>
      adminApi.workSimulationCatalog(
        buildWorkSimulationCatalogSearchParams(params),
      ),
    initialData: initialCatalog,
    staleTime: 30_000,
    enabled: mode === "library",
  });

  useEffect(() => {
    if (mode !== "library") return;
    const query = buildWorkSimulationCatalogRouteSearchParams({
      search,
      clusters: selectedClusters,
      roles: selectedRoles,
      allClusters: initialOptions.clusters,
      allRoles: availableRoles,
      page,
      pageSize,
      defaultPage: 1,
      defaultPageSize: DEFAULT_PAGE_SIZE,
    }).toString();
    const basePath = "/admin/work-simulations/library";
    const nextUrl = query ? `${basePath}?${query}` : basePath;
    if (nextUrl === lastUrlRef.current) return;
    lastUrlRef.current = nextUrl;
    router.replace(nextUrl, { scroll: false });
  }, [
    router,
    search,
    selectedClusters,
    selectedRoles,
    initialOptions.clusters,
    availableRoles,
    page,
    pageSize,
    mode,
  ]);

  useEffect(() => {
    setRows((previous) => {
      const previousByKey = new Map(previous.map((row) => [row.key, row]));
      const nextRows: GenerateRow[] = [];
      selectedClusters.forEach((cluster) => {
        const validRoles = new Set(CAREER_CLUSTER_ROLES[cluster] ?? []);
        selectedRoles.forEach((role) => {
          if (!validRoles.has(role)) return;
          const key = `${cluster}:::${role}`;
          nextRows.push({
            key,
            cluster,
            role,
            taskCount: previousByKey.get(key)?.taskCount ?? DEFAULT_TASK_COUNT,
          });
        });
      });
      return nextRows;
    });
  }, [selectedClusters, selectedRoles]);

  const updateTaskCount = (key: string, value: number) => {
    setRows((previous) =>
      previous.map((row) =>
        row.key === key
          ? {
              ...row,
              taskCount: Number.isFinite(value)
                ? Math.max(1, Math.min(4, Math.trunc(value)))
                : DEFAULT_TASK_COUNT,
            }
          : row,
      ),
    );
  };

  const createBatch = async () => {
    if (rows.length === 0 || isGenerating) return;

    try {
      setIsGenerating(true);
      const selectedSet = new Set(selectedOrganizations);
      const isAllOrganizationsSelected =
        allOrganizationIds.length > 0 &&
        allOrganizationIds.every((organizationId) =>
          selectedSet.has(organizationId),
        );
      const response = await fetch("/api/admin/work-simulations/generations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationIds: selectedOrganizations,
          applyVisibility: {
            visibilityMode: isAllOrganizationsSelected
              ? "ALL_ORGS"
              : "SELECTED_ORGS",
            organizationIds: isAllOrganizationsSelected
              ? undefined
              : selectedOrganizations,
          },
          rows: rows.map((row) => ({
            cluster: row.cluster,
            role: row.role,
            taskCount: row.taskCount,
          })),
        }),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(payload?.error ?? "Failed to create generation batch.");
      }

      const payload = (await response.json()) as { batchId: string };
      toast.success("Generation batch created.");
      router.push(`/admin/work-simulations/generations/${payload.batchId}`);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to create generation batch.",
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const resetLibraryFilters = () => {
    setSearch("");
    setSelectedClusters(initialOptions.clusters);
    setSelectedRoles(initialOptions.roles);
    setPage(1);
    setPageSize(DEFAULT_PAGE_SIZE);
  };

  const deleteTemplate = async (templateId: string) => {
    try {
      setDeletingTemplateId(templateId);
      const response = await fetch(`/api/admin/work-simulations/templates/${templateId}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Failed to delete template.");
      }
      toast.success("Template deleted.");
      await catalogQuery.refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete template.");
    } finally {
      setDeletingTemplateId(null);
    }
  };

  return (
    <AdminPage>
      <AdminPageHeader
        title="Work Simulations"
        description="Manage template library, visibility, and batch generation with explicit filters."
      />

      {mode === "library" ? (
        <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
          <aside className="hidden space-y-4 lg:sticky lg:top-6 lg:block lg:h-fit">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Visible Filters</CardTitle>
              </CardHeader>
              <CardContent>
                {buildLibraryFilterPanel({
                  idPrefix: "desktop",
                  search,
                  pageSize,
                  availableRoles,
                  selectedClusters,
                  selectedRoles,
                  initialClusters: initialOptions.clusters,
                  setSearch,
                  setPageSize,
                  setSelectedClusters,
                  setSelectedRoles,
                  setPage,
                  resetLibraryFilters,
                })}
              </CardContent>
            </Card>
          </aside>

          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Sheet>
                <SheetTrigger asChild>
                  <Button variant="outline" className="lg:hidden">
                    <SlidersHorizontal className="mr-2 size-4" />
                    Filters
                  </Button>
                </SheetTrigger>
                <SheetContent side="left">
                  <SheetHeader>
                    <SheetTitle>Visible Filters</SheetTitle>
                    <SheetDescription>
                      Filter options are always visible with the same filter groups and labels as desktop.
                    </SheetDescription>
                  </SheetHeader>
                  <div className="px-4 pb-4">
                    {buildLibraryFilterPanel({
                      idPrefix: "mobile",
                      search,
                      pageSize,
                      availableRoles,
                      selectedClusters,
                      selectedRoles,
                      initialClusters: initialOptions.clusters,
                      setSearch,
                      setPageSize,
                      setSelectedClusters,
                      setSelectedRoles,
                      setPage,
                      resetLibraryFilters,
                    })}
                  </div>
                </SheetContent>
              </Sheet>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">
                {catalogQuery.data.total} templates
              </Badge>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Template Library</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-md border">
                  <table className="min-w-full text-sm">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className="p-2 text-left">Template</th>
                        <th className="p-2 text-left">Cluster</th>
                        <th className="p-2 text-left">Role</th>
                        <th className="p-2 text-left">Visibility</th>
                        <th className="p-2 text-left">Updated</th>
                        <th className="p-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {catalogQuery.data.items.map((item) => (
                        <tr key={item.id} className="border-t">
                          <td className="p-2">
                            <p className="font-medium">
                              {item.name ?? `${item.role} Simulation`}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Variant {item.variantIndex} · v{item.version}
                            </p>
                          </td>
                          <td className="p-2">{item.cluster}</td>
                          <td className="p-2">{item.role}</td>
                          <td className="p-2">
                            <Badge variant="outline">
                              {item.visibilityMode === "ALL_ORGS"
                                ? "All organizations"
                                : `${item.organizationIds.length} organizations`}
                            </Badge>
                          </td>
                          <td className="p-2 text-xs text-muted-foreground">
                            {new Date(item.updatedAt).toLocaleString()}
                          </td>
                          <td className="p-2 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <Button asChild variant="outline" size="sm">
                                <Link
                                  href={`/admin/work-simulations/templates/${item.id}`}
                                >
                                  Open
                                </Link>
                              </Button>
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <Button variant="destructive" size="sm">Delete</Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>Delete this template?</AlertDialogTitle>
                                    <AlertDialogDescription>
                                      This archives the ready-made simulation and removes it from the library list.
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel disabled={deletingTemplateId === item.id}>
                                      Cancel
                                    </AlertDialogCancel>
                                    <AlertDialogAction
                                      disabled={deletingTemplateId === item.id}
                                      onClick={() => {
                                        void deleteTemplate(item.id);
                                      }}
                                    >
                                      {deletingTemplateId === item.id ? "Deleting..." : "Confirm delete"}
                                    </AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {catalogQuery.data.items.length === 0 ? (
                    <Empty>No templates match current filters.</Empty>
                  ) : null}
                </div>

                <div className="flex items-center justify-between">
                  <p className="text-xs text-muted-foreground">
                    Showing {catalogQuery.data.items.length} of{" "}
                    {catalogQuery.data.total} templates.
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((value) => Math.max(1, value - 1))}
                      disabled={page <= 1}
                    >
                      Previous
                    </Button>
                    <Badge variant="outline">Page {page}</Badge>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((value) => value + 1)}
                      disabled={catalogQuery.data.items.length < pageSize}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </section>
        </div>
      ) : null}

      {mode === "generate" ? (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Bulk Generation</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <FieldLabel>Clusters</FieldLabel>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setSelectedClusters(initialOptions.clusters)
                        }
                      >
                        All
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setSelectedClusters([])}
                      >
                        Clear
                      </Button>
                    </div>
                  </div>
                  <ScrollArea className="h-40 rounded-md border p-2">
                    <div className="space-y-2">
                      {initialOptions.clusters.map((cluster) => {
                        const checked = selectedClusters.includes(cluster);
                        return (
                          <label
                            key={cluster}
                            className="flex items-center gap-2 rounded px-2 py-1"
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(next) =>
                                setSelectedClusters((current) =>
                                  toggleValue(current, cluster, next === true),
                                )
                              }
                            />
                            <span>{cluster}</span>
                          </label>
                        );
                      })}
                    </div>
                  </ScrollArea>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <FieldLabel>Roles</FieldLabel>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setSelectedRoles(availableRoles)}
                      >
                        All
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setSelectedRoles([])}
                      >
                        Clear
                      </Button>
                    </div>
                  </div>
                  <ScrollArea className="h-40 rounded-md border p-2">
                    <div className="space-y-2">
                      {availableRoles.map((role) => {
                        const checked = selectedRoles.includes(role);
                        return (
                          <label
                            key={role}
                            className="flex items-center gap-2 rounded px-2 py-1"
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(next) =>
                                setSelectedRoles((current) =>
                                  toggleValue(current, role, next === true),
                                )
                              }
                            />
                            <span>{role}</span>
                          </label>
                        );
                      })}
                    </div>
                  </ScrollArea>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <FieldLabel>Organizations</FieldLabel>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setSelectedOrganizations(
                            initialOptions.organizations.map(
                              (organization) => organization.id,
                            ),
                          )
                        }
                      >
                        All
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setSelectedOrganizations([])}
                      >
                        Clear
                      </Button>
                    </div>
                  </div>
                  <ScrollArea className="h-40 rounded-md border p-2">
                    <div className="space-y-2">
                      {initialOptions.organizations.map((organization) => {
                        const checked = selectedOrganizations.includes(
                          organization.id,
                        );
                        return (
                          <label
                            key={organization.id}
                            className="flex items-center gap-2 rounded px-2 py-1"
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(next) =>
                                setSelectedOrganizations((current) =>
                                  toggleValue(
                                    current,
                                    organization.id,
                                    next === true,
                                  ),
                                )
                              }
                            />
                            <span>{organization.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  </ScrollArea>
                </div>
              </div>

              <div className="flex items-center justify-end">
                <Button
                  onClick={createBatch}
                  disabled={rows.length === 0 || isGenerating}
                >
                  {isGenerating
                    ? "Starting generation..."
                    : "Generate simulations"}
                </Button>
              </div>

              <div className="rounded-md border">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="p-2 text-left">Cluster</th>
                      <th className="p-2 text-left">Job role</th>
                      <th className="p-2 text-left">Tasks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.key} className="border-t">
                        <td className="p-2">{row.cluster}</td>
                        <td className="p-2">{row.role}</td>
                        <td className="p-2">
                          <Input
                            type="number"
                            min={1}
                            max={4}
                            value={row.taskCount}
                            onChange={(event) =>
                              updateTaskCount(
                                row.key,
                                Number(
                                  event.target.value || DEFAULT_TASK_COUNT,
                                ),
                              )
                            }
                            className="h-9 w-24"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {rows.length === 0 ? (
                  <Empty>
                    Select clusters and roles to build generation rows.
                  </Empty>
                ) : null}
              </div>

              <p className="text-xs text-muted-foreground">
                One workflow run is created for each cluster/role row.
              </p>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </AdminPage>
  );
}
