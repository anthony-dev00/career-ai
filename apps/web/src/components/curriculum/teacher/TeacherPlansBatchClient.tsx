"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";

import type { TeacherPlanListItem } from "@/lib/curriculum/types";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { classNestedBreadcrumbs } from "@/components/curriculum/manage/staff/staff-breadcrumbs";

interface TeacherPlansBatchClientProps {
  classId: string;
  className: string;
}

export function TeacherPlansBatchClient({
  classId,
  className,
}: TeacherPlansBatchClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const qParam = searchParams.get("q") ?? "";
  const lessonParam = searchParams.get("lesson") ?? "all";
  const templateParam = searchParams.get("template") ?? "all";

  const [plans, setPlans] = React.useState<TeacherPlanListItem[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [planLoadError, setPlanLoadError] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState(qParam);
  const [lessonFilter, setLessonFilter] = React.useState<string>(lessonParam);
  const [templateFilter, setTemplateFilter] = React.useState<string>(templateParam);

  React.useEffect(() => {
    setSearch(qParam);
  }, [qParam]);

  React.useEffect(() => {
    setLessonFilter(lessonParam);
  }, [lessonParam]);

  React.useEffect(() => {
    setTemplateFilter(templateParam);
  }, [templateParam]);

  React.useEffect(() => {
    const t = setTimeout(() => {
      const trimmed = search.trim();
      if (trimmed === qParam) return;
      const params = new URLSearchParams(searchParams.toString());
      if (trimmed) params.set("q", trimmed);
      else params.delete("q");
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }, 400);
    return () => clearTimeout(t);
  }, [search, qParam, pathname, router, searchParams]);

  function pushSelectParams(next: { lesson?: string; template?: string }) {
    const params = new URLSearchParams(searchParams.toString());
    const lesson = next.lesson ?? lessonFilter;
    const template = next.template ?? templateFilter;
    if (lesson === "all") params.delete("lesson");
    else params.set("lesson", lesson);
    if (template === "all") params.delete("template");
    else params.set("template", template);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  React.useEffect(() => {
    const controller = new AbortController();

    async function loadPlans() {
      setIsLoading(true);
      setPlanLoadError(null);
      try {
        const response = await fetch(
          `/api/curriculum/classes/${classId}/teacher/plans`,
          { signal: controller.signal },
        );
        if (!response.ok) {
          throw new Error(`Failed to load plans: ${response.status} ${response.statusText}`);
        }
        const json = (await response.json()) as { data: TeacherPlanListItem[] };
        setPlans(json.data ?? []);
      } catch (error) {
        if ((error as { name?: string } | undefined)?.name !== "AbortError") {
          console.error("Error loading teacher plans:", error);
          setPlanLoadError("Failed to load plans. Please try again.");
        }
      } finally {
        setIsLoading(false);
      }
    }

    void loadPlans();

    return () => controller.abort();
  }, [classId]);

  const lessonOptions = React.useMemo(
    () =>
      Array.from(
        new Map(
          plans.map((plan) => [plan.lessonId, { id: plan.lessonId, title: plan.lessonTitle }]),
        ).values(),
      ),
    [plans],
  );

  const templateOptions = React.useMemo(
    () => Array.from(new Set(plans.map((plan) => plan.templateType))).sort(),
    [plans],
  );

  const filteredPlans = React.useMemo(() => {
    const query = search.trim().toLowerCase();

    return plans.filter((plan) => {
      if (lessonFilter !== "all" && plan.lessonId !== lessonFilter) {
        return false;
      }
      if (templateFilter !== "all" && plan.templateType !== templateFilter) {
        return false;
      }
      if (!query) {
        return true;
      }

      return (
        plan.studentName.toLowerCase().includes(query) ||
        plan.studentEmail.toLowerCase().includes(query) ||
        plan.lessonTitle.toLowerCase().includes(query)
      );
    });
  }, [lessonFilter, plans, search, templateFilter]);

  return (
    <div className="space-y-6">
      <StaffPageHeader
        breadcrumbs={classNestedBreadcrumbs(classId, className, "Plan review")}
        title="Plan review"
        description={`Review student goal plans for ${className}. Filters and search are saved in the URL.`}
      />

      <div className="rounded-xl border border-border bg-card p-5 text-card-foreground shadow-sm">
        <div className="grid gap-3 md:grid-cols-[1fr_220px_220px]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Search students and lessons"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search student or lesson..."
              className="pl-9"
            />
          </div>
          <Select
            value={lessonFilter}
            onValueChange={(v) => {
              setLessonFilter(v);
              pushSelectParams({ lesson: v });
            }}
          >
            <SelectTrigger aria-label="Filter by lesson">
              <SelectValue placeholder="All lessons" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All lessons</SelectItem>
              {lessonOptions.map((lesson) => (
                <SelectItem key={lesson.id} value={lesson.id}>
                  {lesson.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={templateFilter}
            onValueChange={(v) => {
              setTemplateFilter(v);
              pushSelectParams({ template: v });
            }}
          >
            <SelectTrigger aria-label="Filter by plan type">
              <SelectValue placeholder="All plan types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All plan types</SelectItem>
              {templateOptions.map((templateType) => (
                <SelectItem key={templateType} value={templateType}>
                  {templateType}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card text-card-foreground shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Student</TableHead>
              <TableHead>Lesson</TableHead>
              <TableHead>Plan type</TableHead>
              <TableHead>Completeness</TableHead>
              <TableHead>Comments</TableHead>
              <TableHead>Last updated</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className="h-28 text-center text-sm text-muted-foreground">
                  Loading plans...
                </TableCell>
              </TableRow>
            ) : planLoadError ? (
              <TableRow>
                <TableCell colSpan={7} className="h-28 text-center text-sm text-destructive">
                  {planLoadError}
                </TableCell>
              </TableRow>
            ) : filteredPlans.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-28 text-center text-sm text-muted-foreground">
                  No plans match the current filters.
                </TableCell>
              </TableRow>
            ) : (
              filteredPlans.map((plan) => (
                <TableRow key={`${plan.studentId}:${plan.lessonId}`}>
                  <TableCell>
                    <div>
                      <p className="text-sm font-medium text-foreground">{plan.studentName}</p>
                      <p className="text-xs text-muted-foreground">{plan.studentEmail}</p>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-foreground">{plan.lessonTitle}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{plan.templateType}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={plan.completionPercent === 100 ? "success" : "secondary"}>
                      {plan.completionPercent}% complete
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={plan.commentCount > 0 ? "warning" : "outline"}>
                      {plan.commentCount} comment{plan.commentCount === 1 ? "" : "s"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {new Date(plan.lastUpdated).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button asChild size="sm" variant="outline">
                      <Link
                        href={`/curriculum/manage/classes/${classId}/plans/${plan.studentId}?lessonId=${plan.lessonId}`}
                      >
                        View review
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
