"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  CheckCircle2,
  Loader2,
  FolderOpen,
  Eye,
  FileQuestion,
  MoreVertical,
  Archive,
  ArchiveRestore,
  Sparkles,
  FileDown,
  Globe,
  GlobeLock,
} from "lucide-react";
import Link from "next/link";
import {
  useAllCurriculumRows,
  useGenerateQuizzes,
  useArchiveQuizzes,
  useSetDefaultQuiz,
  useDeleteQuiz,
  useDownloadSyllabus,
  usePublishTemplate,
  type CurriculumRow,
} from "@/lib/curriculum/admin-queries";
import type { TemplateListItem } from "./CurriculumContext";
import { GRADE_LEVELS, useCurriculum } from "./CurriculumContext";

// ─── Types ──────────────────────────────────────────────────────

interface CurriculumAllClientProps {
  templates: TemplateListItem[];
}

// ─── Component ──────────────────────────────────────────────────

export function CurriculumAllClient({ templates }: CurriculumAllClientProps) {
  const [filterSlug, setFilterSlug] = useState<string | null>(null);
  const [filterGrade, setFilterGrade] = useState<number | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const { selectedFamily, selectedDays, selectedIddMode } = useCurriculum();

  const { data: rows = [], isLoading, error } = useAllCurriculumRows(
    filterSlug,
    filterGrade,
  );

  const quizMutation = useGenerateQuizzes();
  const archiveMutation = useArchiveQuizzes();
  const setDefaultMutation = useSetDefaultQuiz();
  const deleteQuizMutation = useDeleteQuiz();
  const syllabusMutation = useDownloadSyllabus();
  const publishMutation = usePublishTemplate();

  // Split active vs archived
  const activeRows = rows.filter((r) => !r.archived);
  const archivedRows = rows.filter((r) => r.archived);

  // Apply V2 context filters client-side
  const filterByContext = (r: CurriculumRow) => {
    if (selectedFamily && selectedFamily !== "all" && r.familySlug !== selectedFamily) return false;
    if (selectedDays && selectedDays !== 0 && r.daysPerWeek !== selectedDays) return false;
    if (selectedIddMode !== null && r.iddMode !== selectedIddMode) return false;
    return true;
  };

  const displayRows = (showArchived ? archivedRows : activeRows).filter(filterByContext);

  const anyBusy =
    quizMutation.isPending ||
    archiveMutation.isPending ||
    setDefaultMutation.isPending ||
    deleteQuizMutation.isPending ||
    syllabusMutation.isPending ||
    publishMutation.isPending;

  return (
    <div className="space-y-4">
      {/* ── Filters ──────────────────────────────────────────────── */}
      <div className="flex items-center gap-3">
        <Select
          value={filterSlug ?? "__all__"}
          onValueChange={(v) => setFilterSlug(v === "__all__" ? null : v)}
        >
          <SelectTrigger className="w-[280px]">
            <SelectValue placeholder="All Curriculum" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All Curriculum</SelectItem>
            {templates.map((t) => (
              <SelectItem key={t.slug} value={t.slug}>
                {t.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filterGrade != null ? String(filterGrade) : "__all__"}
          onValueChange={(v) =>
            setFilterGrade(v === "__all__" ? null : parseInt(v, 10))
          }
        >
          <SelectTrigger className="w-[140px]">
            <SelectValue placeholder="All Grades" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All Grades</SelectItem>
            {GRADE_LEVELS.map((g) => (
              <SelectItem key={g} value={String(g)}>
                Grade {g}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="ml-auto flex items-center gap-2">
          {archivedRows.length > 0 && (
            <Button
              variant={showArchived ? "default" : "outline"}
              size="sm"
              onClick={() => setShowArchived(!showArchived)}
            >
              <Archive className="mr-1 h-3 w-3" />
              Archived ({archivedRows.length})
            </Button>
          )}
        </div>
      </div>

      {/* ── Mutation feedback ────────────────────────────────────── */}
      {quizMutation.isSuccess && (
        <FeedbackBanner variant="success">
          {quizMutation.data?.type === "quiz" ? "Quiz" : "Test"} generation
          triggered: {quizMutation.data?.triggered} of{" "}
          {quizMutation.data?.totalGroups} started
        </FeedbackBanner>
      )}
      {archiveMutation.isSuccess && (
        <FeedbackBanner variant="info">{archiveMutation.data}</FeedbackBanner>
      )}
      {setDefaultMutation.isSuccess && (
        <FeedbackBanner variant="success">
          {setDefaultMutation.data}
        </FeedbackBanner>
      )}
      {deleteQuizMutation.isSuccess && (
        <FeedbackBanner variant="info">
          {deleteQuizMutation.data}
        </FeedbackBanner>
      )}
      {syllabusMutation.isSuccess && (
        <FeedbackBanner variant="success">
          Downloaded {syllabusMutation.data}
        </FeedbackBanner>
      )}
      {publishMutation.isSuccess && (
        <FeedbackBanner variant="success">
          {publishMutation.data?.isPublished
            ? "Template published successfully."
            : "Template unpublished successfully."}
        </FeedbackBanner>
      )}
      {[quizMutation, archiveMutation, setDefaultMutation, deleteQuizMutation, syllabusMutation, publishMutation]
        .filter((m) => m.isError)
        .map((m, i) => (
          <FeedbackBanner key={i} variant="error">
            {m.error?.message ?? "Operation failed"}
          </FeedbackBanner>
        ))}

      {/* ── Table ────────────────────────────────────────────────── */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : error ? (
        <FeedbackBanner variant="error">Failed to load curriculum data</FeedbackBanner>
      ) : displayRows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-white p-8 text-center">
          <FolderOpen className="mx-auto mb-3 h-10 w-10 text-muted-foreground/50" />
          <p className="text-sm font-medium text-foreground">
            {showArchived
              ? "No archived curriculum found"
              : "No curriculum generated yet"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {showArchived
              ? "Archive quizzes and tests from the active view."
              : "Go to the Generate tab to create your first curriculum."}
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-white shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[240px]">Curriculum</TableHead>
                <TableHead className="w-[120px]">Family</TableHead>
                <TableHead className="w-[70px]">Days</TableHead>
                <TableHead className="w-[60px]">IDD</TableHead>
                <TableHead className="w-[70px]">Grade</TableHead>
                <TableHead className="w-[100px]">Lessons</TableHead>
                <TableHead className="w-[80px]">Quizzes</TableHead>
                <TableHead className="w-[80px]">Tests</TableHead>
                <TableHead className="w-[100px]">Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {displayRows.map((row) => (
                <CurriculumTableRow
                  key={`${row.slug}-${row.grade}-${row.version}`}
                  row={row}
                  anyBusy={anyBusy}
                  showArchived={showArchived}
                  quizMutation={quizMutation}
                  archiveMutation={archiveMutation}
                  setDefaultMutation={setDefaultMutation}
                  deleteQuizMutation={deleteQuizMutation}
                  syllabusMutation={syllabusMutation}
                  publishMutation={publishMutation}
                />
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

// ─── Helpers ────────────────────────────────────────────────────

function formatFamilySlug(slug: string): string {
  // "36-weeks" → "36-Week", "52-weeks" → "52-Week", "36-weeks-quarterly" → "36-Week (Q)", etc.
  const map: Record<string, string> = {
    "36-weeks": "36-Week",
    "36-weeks-quarterly": "36-Week (Q)",
    "52-weeks": "52-Week",
    "32-weeks-semester": "32-Week",
  };
  return map[slug] ?? slug;
}

// ─── Table Row ──────────────────────────────────────────────────

function CurriculumTableRow({
  row,
  anyBusy,
  showArchived,
  quizMutation,
  archiveMutation,
  setDefaultMutation,
  deleteQuizMutation,
  syllabusMutation,
  publishMutation,
}: {
  row: CurriculumRow;
  anyBusy: boolean;
  showArchived: boolean;
  quizMutation: ReturnType<typeof useGenerateQuizzes>;
  archiveMutation: ReturnType<typeof useArchiveQuizzes>;
  setDefaultMutation: ReturnType<typeof useSetDefaultQuiz>;
  deleteQuizMutation: ReturnType<typeof useDeleteQuiz>;
  syllabusMutation: ReturnType<typeof useDownloadSyllabus>;
  publishMutation: ReturnType<typeof usePublishTemplate>;
}) {
  const isComplete = row.lessonCount >= row.totalExpected;
  const hasQuizzes = row.quizCount > 0;
  const hasTests = row.testCount > 0;

  return (
    <TableRow>
      {/* Curriculum name */}
      <TableCell className="font-medium">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm">{row.templateName}</span>
          <Badge variant="outline" className="font-mono text-xs">
            v{row.version}
          </Badge>
        </div>
      </TableCell>

      {/* Family */}
      <TableCell>
        <span className="text-xs text-muted-foreground">
          {formatFamilySlug(row.familySlug)}
        </span>
      </TableCell>

      {/* Days */}
      <TableCell>
        <span className="text-xs text-muted-foreground">
          {row.daysPerWeek}/wk
        </span>
      </TableCell>

      {/* IDD */}
      <TableCell>
        {row.iddMode && (
          <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200 text-xs">
            IDD
          </Badge>
        )}
      </TableCell>

      {/* Grade */}
      <TableCell>
        <Badge variant="secondary" className="text-xs">
          G{row.grade}
        </Badge>
      </TableCell>

      {/* Lessons */}
      <TableCell>
        <span className="text-sm">
          {row.lessonCount}
          <span className="text-muted-foreground">/{row.totalExpected}</span>
        </span>
      </TableCell>

      {/* Quizzes */}
      <TableCell>
        {hasQuizzes ? (
          <span className="text-sm text-foreground">{row.quizCount}</span>
        ) : (
          <span className="text-sm text-muted-foreground">—</span>
        )}
      </TableCell>

      {/* Tests */}
      <TableCell>
        {hasTests ? (
          <span className="text-sm text-foreground">{row.testCount}</span>
        ) : (
          <span className="text-sm text-muted-foreground">—</span>
        )}
      </TableCell>

      {/* Status */}
      <TableCell>
        <div className="flex flex-col gap-1">
          {isComplete ? (
            <Badge
              variant="outline"
              className="gap-1 border-emerald-200 bg-emerald-50 text-emerald-700"
            >
              <CheckCircle2 className="h-3 w-3" />
              Complete
            </Badge>
          ) : (
            <Badge variant="outline" className="gap-1 text-amber-600">
              Partial
            </Badge>
          )}
          {row.templateId && (
            row.isPublished ? (
              <Badge variant="outline" className="gap-1 border-blue-200 bg-blue-50 text-blue-700 text-xs">
                <Globe className="h-3 w-3" />
                Published
              </Badge>
            ) : (
              <Badge variant="outline" className="gap-1 text-muted-foreground text-xs">
                Draft
              </Badge>
            )
          )}
        </div>
      </TableCell>

      {/* Actions */}
      <TableCell className="text-right">
        <div className="flex items-center justify-end gap-1">
          {/* Open: redirects to the first lesson's consolidated doc viewer */}
          <Button variant="ghost" size="sm" className="h-8" asChild>
            <Link
              href={`/admin/curriculum/open?slug=${encodeURIComponent(row.slug)}&grade=${row.grade}&version=${row.version}`}
            >
              <Eye className="mr-1 h-3 w-3" />
              Open
            </Link>
          </Button>

          {/* No quizzes: Generate Quizzes */}
          {!hasQuizzes && !showArchived && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8"
              onClick={() =>
                quizMutation.mutate({
                  slug: row.slug,
                  grade: row.grade,
                  version: row.version,
                  type: "quiz",
                  familySlug: row.familySlug,
                  daysPerWeek: row.daysPerWeek,
                  iddMode: row.iddMode,
                })
              }
              disabled={anyBusy}
            >
              {quizMutation.isPending &&
              quizMutation.variables?.type === "quiz" ? (
                <Loader2 className="mr-1 h-3 w-3 animate-spin" />
              ) : (
                <Sparkles className="mr-1 h-3 w-3" />
              )}
              Gen Quiz
            </Button>
          )}

          {/* Three-dot menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {/* Publish / Unpublish toggle */}
              {row.templateId && (
                <>
                  <DropdownMenuItem
                    onClick={() =>
                      publishMutation.mutate({
                        templateId: row.templateId!,
                        isPublished: !row.isPublished,
                      })
                    }
                    disabled={anyBusy}
                  >
                    {row.isPublished ? (
                      <>
                        <GlobeLock className="mr-2 h-4 w-4" />
                        Unpublish
                      </>
                    ) : (
                      <>
                        <Globe className="mr-2 h-4 w-4" />
                        Publish
                      </>
                    )}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              {/* Syllabus PDF download — two formats */}
              <DropdownMenuItem
                onClick={() =>
                  syllabusMutation.mutate({
                    slug: row.slug,
                    grade: row.grade,
                    format: "full",
                  })
                }
                disabled={syllabusMutation.isPending}
              >
                {syllabusMutation.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <FileDown className="mr-2 h-4 w-4" />
                )}
                Syllabus PDF (Full)
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  syllabusMutation.mutate({
                    slug: row.slug,
                    grade: row.grade,
                    format: "compact",
                  })
                }
                disabled={syllabusMutation.isPending}
              >
                {syllabusMutation.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <FileDown className="mr-2 h-4 w-4" />
                )}
                Syllabus PDF (2-Page)
              </DropdownMenuItem>

              {!showArchived && (
                <>
                  <DropdownMenuSeparator />
                  {!hasQuizzes && (
                    <DropdownMenuItem
                      onClick={() =>
                        quizMutation.mutate({
                          slug: row.slug,
                          grade: row.grade,
                          version: row.version,
                          type: "quiz",
                          familySlug: row.familySlug,
                          daysPerWeek: row.daysPerWeek,
                          iddMode: row.iddMode,
                        })
                      }
                    >
                      <FileQuestion className="mr-2 h-4 w-4" />
                      Generate Quizzes
                    </DropdownMenuItem>
                  )}
                  {!hasTests && (
                    <DropdownMenuItem
                      onClick={() =>
                        quizMutation.mutate({
                          slug: row.slug,
                          grade: row.grade,
                          version: row.version,
                          type: "test",
                          familySlug: row.familySlug,
                          daysPerWeek: row.daysPerWeek,
                          iddMode: row.iddMode,
                        })
                      }
                    >
                      <FileQuestion className="mr-2 h-4 w-4" />
                      Generate Tests
                    </DropdownMenuItem>
                  )}
                  {/*
                   * "Regenerate Quizzes / Tests / Lessons" nuke buttons removed —
                   * replaced by per-doc branching via
                   * /admin/curriculum/docs/[docId] → Start regen branch (Layer 3),
                   * and (once shipped) inline/per-element AI edits (Layer 1/2).
                   * Template-level wholesale regen, if ever needed again, should
                   * go through a branch review flow rather than overwriting main.
                   */}
                  {/* Quiz Versions submenu */}
                  {row.quizVersions.length > 1 && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuSub>
                        <DropdownMenuSubTrigger>
                          <FileQuestion className="mr-2 h-4 w-4" />
                          Quiz Versions ({row.quizVersions.length})
                        </DropdownMenuSubTrigger>
                        <DropdownMenuSubContent>
                          {row.quizVersions.map((qv) => (
                            <DropdownMenuSub key={qv.id}>
                              <DropdownMenuSubTrigger className="gap-2">
                                <span className="font-mono text-xs">
                                  v{qv.version}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  {qv.type}
                                </span>
                                {qv.isDefault && (
                                  <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                )}
                              </DropdownMenuSubTrigger>
                              <DropdownMenuSubContent>
                                {!qv.isDefault && (
                                  <DropdownMenuItem
                                    onClick={() =>
                                      setDefaultMutation.mutate({
                                        quizId: qv.id,
                                        type: qv.type,
                                        slug: row.slug,
                                        grade: row.grade,
                                        version: row.version,
                                      })
                                    }
                                  >
                                    <CheckCircle2 className="mr-2 h-4 w-4" />
                                    Make Default
                                  </DropdownMenuItem>
                                )}
                                {qv.isDefault ? (
                                  <DropdownMenuItem disabled>
                                    <Archive className="mr-2 h-4 w-4" />
                                    Cannot delete default
                                  </DropdownMenuItem>
                                ) : (
                                  <DropdownMenuItem
                                    onClick={() => {
                                      if (
                                        confirm(
                                          `Delete ${qv.type} v${qv.version}? This also removes the local artifact file.`,
                                        )
                                      ) {
                                        deleteQuizMutation.mutate({
                                          quizId: qv.id,
                                          type: qv.type,
                                          slug: row.slug,
                                          grade: row.grade,
                                          curriculumVersion: row.version,
                                        });
                                      }
                                    }}
                                    className="text-red-600"
                                  >
                                    <Archive className="mr-2 h-4 w-4" />
                                    Delete v{qv.version}
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuSubContent>
                            </DropdownMenuSub>
                          ))}
                        </DropdownMenuSubContent>
                      </DropdownMenuSub>
                    </>
                  )}

                  {(hasQuizzes || hasTests) && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={() =>
                          archiveMutation.mutate({
                            slug: row.slug,
                            grade: row.grade,
                            action: "archive",
                          })
                        }
                        className="text-amber-600"
                      >
                        <Archive className="mr-2 h-4 w-4" />
                        Archive Quizzes & Tests
                      </DropdownMenuItem>
                    </>
                  )}
                </>
              )}

              {showArchived && (
                <DropdownMenuItem
                  onClick={() =>
                    archiveMutation.mutate({
                      slug: row.slug,
                      grade: row.grade,
                      action: "unarchive",
                    })
                  }
                >
                  <ArchiveRestore className="mr-2 h-4 w-4" />
                  Unarchive
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </TableCell>
    </TableRow>
  );
}

// ─── Feedback Banner ────────────────────────────────────────────

function FeedbackBanner({
  variant,
  children,
}: {
  variant: "success" | "error" | "info";
  children: React.ReactNode;
}) {
  const styles = {
    success: "border-emerald-200 bg-emerald-50 text-emerald-700",
    error: "border-red-200 bg-red-50 text-red-700",
    info: "border-border bg-secondary/20 text-foreground",
  };

  return (
    <div className={`rounded-xl border p-3 ${styles[variant]}`}>
      <p className="text-sm">{children}</p>
    </div>
  );
}
