"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Users,
  BookOpen,
  Copy,
  RefreshCw,
  XCircle,
  BarChart3,
  GraduationCap,
  ArrowRight,
  Pencil,
  Link as LinkIcon,
  Check,
  AlertTriangle,
  Play,
  CalendarClock,
  Download,
  FileSpreadsheet,
} from "lucide-react";

import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ClassPacingPanel } from "./class-pacing-panel";
import { ClassUpsertDialog } from "./class-upsert-dialog";
import { ClassAnnouncementsSection } from "./ClassAnnouncementsSection";
import { ExportGradesDialog } from "./teacher/ExportGradesDialog";
import { TeksCoveragePanel } from "./teacher/TeksCoveragePanel";
import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { classDetailBreadcrumbs } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import { ClassNavTabs } from "@/components/curriculum/manage/staff/ClassNavTabs";
import type {
  ClassWithDetails,
  ClassQuickStats,
  JoinCodeData,
} from "@/lib/curriculum/types";

// ---- Props ------------------------------------------------------------------

interface UnitProgressSummary {
  id: string;
  name: string;
  order: number;
  weekCount: number;
  lessonCount: number;
  avgCompletionPercent: number;
}

interface ClassDashboardClientProps {
  classId: string;
  classData: ClassWithDetails;
  stats: ClassQuickStats;
  joinCode: JoinCodeData | null;
  curriculum: {
    templateName: string;
    modelType: string;
    unitCount: number;
  } | null;
  isTemplateSubscribed: boolean;
  unitProgress?: UnitProgressSummary[];
  /** Units for TEKS coverage filter (ids + names from class curriculum) */
  teksUnitOptions?: Array<{ id: string; name: string }>;
  currentUserId: string;
  canManageAnnouncements: boolean;
  announcementsIsOrgAdmin: boolean;
  role: "ORG_ADMIN" | "TEACHER";
}

/**
 * Renders the classroom dashboard used to view and manage a class, including header, start banner,
 * quick stats, curriculum details, join-code controls, pacing panel, unit progress, quick links,
 * and the edit-class dialog.
 *
 * @param props - Component props
 * @param props.classId - Identifier for the class
 * @param props.classData - Class metadata (name, description, teacherName, startsAt, etc.)
 * @param props.stats - Aggregated statistics (studentCount, avgCompletionPercent, avgQuizScore, avgTestScore)
 * @param props.joinCode - Initial join-code data or `null`
 * @param props.curriculum - Assigned curriculum metadata or `null`
 * @param props.isTemplateSubscribed - Whether the organization is currently subscribed to the curriculum template
 * @param props.unitProgress - Optional list of unit progress entries to display
 * @param props.teksUnitOptions - Optional unit id/name list for TEKS coverage filters
 * @param props.currentUserId - Signed-in user id (announcement moderation UI)
 * @param props.canManageAnnouncements - Whether the user may post and moderate class announcements
 * @param props.announcementsIsOrgAdmin - Whether the user is an org admin (broader moderation)
 * @returns The fully composed class dashboard React element
 */

export function ClassDashboardClient({
  classId,
  classData,
  stats,
  joinCode: initialJoinCode,
  curriculum,
  isTemplateSubscribed,
  unitProgress,
  teksUnitOptions = [],
  currentUserId,
  canManageAnnouncements,
  announcementsIsOrgAdmin,
  role,
}: ClassDashboardClientProps) {
  const router = useRouter();

  // Dialog state
  const [editOpen, setEditOpen] = useState(false);

  // Class start state
  const [startLoading, setStartLoading] = useState(false);

  // Join code state
  const [joinCode, setJoinCode] = useState<JoinCodeData | null>(initialJoinCode);
  const [codeCopied, setCodeCopied] = useState(false);
  const [shareLinkCopied, setShareLinkCopied] = useState(false);
  const [codeLoading, setCodeLoading] = useState(false);

  // ---- Handlers -------------------------------------------------------------

  function handleEditSuccess(updated: ClassWithDetails | null): void {
    if (updated !== null) {
      // Refresh server data to reflect the name/description change
      router.refresh();
    }
  }

  async function handleStartClass() {
    setStartLoading(true);
    try {
      const res = await fetch(`/api/curriculum/classes/${classId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ startsAt: new Date().toISOString() }),
      });
      if (res.ok) {
        toast.success("Class started!");
        router.refresh();
      } else {
        const body = await res.json().catch(() => ({}));
        toast.error((body as { error?: string }).error ?? "Failed to start class.");
      }
    } catch {
      toast.error("Network error — please check your connection and try again.");
    } finally {
      setStartLoading(false);
    }
  }

  async function handleCopyCode() {
    if (!joinCode) return;
    try {
      await navigator.clipboard.writeText(joinCode.code);
      setCodeCopied(true);
      setTimeout(() => setCodeCopied(false), 2000);
    } catch {
      toast.error("Could not copy to clipboard. Please copy the code manually.");
    }
  }

  async function handleCopyShareLink() {
    if (!joinCode) return;
    const shareLink = `${window.location.origin}/curriculum/join?code=${joinCode.code}`;
    try {
      await navigator.clipboard.writeText(shareLink);
      setShareLinkCopied(true);
      setTimeout(() => setShareLinkCopied(false), 2000);
    } catch {
      toast.error("Could not copy to clipboard. Please copy the link manually.");
    }
  }

  async function handleGenerateCode() {
    setCodeLoading(true);
    try {
      const res = await fetch(`/api/curriculum/classes/${classId}/join-code`, {
        method: "POST",
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        setJoinCode(body.data ?? body);
      } else {
        toast.error((body as { error?: string }).error ?? "Failed to generate join code.");
      }
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setCodeLoading(false);
    }
  }

  async function handleDisableCode() {
    setCodeLoading(true);
    try {
      const res = await fetch(`/api/curriculum/classes/${classId}/join-code`, {
        method: "DELETE",
      });
      if (res.ok) {
        setJoinCode(null);
      } else {
        const body = await res.json().catch(() => ({}));
        toast.error((body as { error?: string }).error ?? "Failed to disable join code.");
      }
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setCodeLoading(false);
    }
  }

  // ---- Render ---------------------------------------------------------------

  return (
    <div className="space-y-6">
      <StaffPageHeader
        breadcrumbs={classDetailBreadcrumbs(classData.name)}
        title={classData.name}
        description={
          [
            classData.description,
            `Teacher: ${classData.teacherName}`,
          ]
            .filter(Boolean)
            .join(" · ") || undefined
        }
        primaryAction={
          <ExportGradesDialog
            classId={classId}
            trigger={
              <Button>
                <Download className="mr-2 size-4" />
                Export grades
              </Button>
            }
          />
        }
        secondaryActions={
          <Button
            variant="outline"
            size="sm"
            sound="swoosh"
            onClick={() => setEditOpen(true)}
          >
            <Pencil className="mr-2 size-4" />
            Edit class
          </Button>
        }
      />

      <ClassNavTabs classId={classId} role={role} />

      {/* Start Class Banner — shown if class has not started yet */}
      {!classData.startsAt || new Date(classData.startsAt) > new Date() ? (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="pt-6">
            <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary/10">
                <Play className="size-7 text-primary" />
              </div>
              <div className="flex-1 space-y-1">
                <h2 className="text-lg font-semibold text-foreground" suppressHydrationWarning>
                  {classData.startsAt
                    ? `Class scheduled to start on ${new Date(classData.startsAt).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" })} at ${new Date(classData.startsAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`
                    : "This class has not started yet"}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {classData.startsAt
                    ? "The class will unlock content for students at the scheduled time. You can start it now instead."
                    : "Start the class to unlock curriculum content for your students. Weeks will unlock progressively from the start date."}
                </p>
              </div>
              <Button
                size="lg"
                className="shrink-0 gap-2"
                onClick={handleStartClass}
                disabled={startLoading}
              >
                {startLoading ? (
                  <RefreshCw className="size-4 animate-spin" />
                ) : (
                  <Play className="size-4" />
                )}
                Start Class Now
              </Button>
            </div>
            {classData.startsAt && (
              <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground justify-center sm:justify-start" suppressHydrationWarning>
                <CalendarClock className="size-3.5" />
                Scheduled: {new Date(classData.startsAt).toLocaleString()}
              </p>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Section 2: Quick Stats Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard
          icon={<Users className="size-5 text-muted-foreground" />}
          label="Students"
          value={String(stats.studentCount)}
        />
        <StatCard
          icon={<BarChart3 className="size-5 text-muted-foreground" />}
          label="Avg Completion"
          value={stats.avgCompletionPercent != null ? `${Math.round(stats.avgCompletionPercent)}%` : "--"}
        />
        <StatCard
          icon={<BookOpen className="size-5 text-muted-foreground" />}
          label="Avg Quiz"
          value={stats.avgQuizScore != null ? `${Math.round(stats.avgQuizScore)}%` : "--"}
        />
        <StatCard
          icon={<GraduationCap className="size-5 text-muted-foreground" />}
          label="Avg Test"
          value={stats.avgTestScore != null ? `${Math.round(stats.avgTestScore)}%` : "--"}
        />
      </div>

      {/* Section 3 + 4: Curriculum Card & Join Code Card */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Section 3: Curriculum Card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Curriculum</CardTitle>
          </CardHeader>
          <CardContent>
            {curriculum ? (
              <div className="space-y-3">
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">{curriculum.templateName}</p>
                  <p className="text-xs text-muted-foreground">
                    Model: {curriculum.modelType}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {curriculum.unitCount} {curriculum.unitCount === 1 ? "unit" : "units"}
                  </p>
                </div>
                {!isTemplateSubscribed ? (
                  <div className="flex items-start gap-2 rounded-md bg-amber-50 border border-amber-200 px-3 py-2">
                    <AlertTriangle className="size-4 text-amber-600 mt-0.5 shrink-0" />
                    <p className="text-xs text-amber-800">
                      Your organization is no longer subscribed to this curriculum template. Existing content is preserved.
                    </p>
                  </div>
                ) : null}
                <Link
                  href={`/curriculum/classes/${classId}`}
                  className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                >
                  View Curriculum
                  <ArrowRight className="size-3.5" />
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">No curriculum assigned yet.</p>
                <p className="text-xs text-muted-foreground">
                  To assign a curriculum, create a new class with a template selected, or contact your org admin.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Section 4: Join Code Card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Join Code</CardTitle>
          </CardHeader>
          <CardContent>
            {joinCode ? (
              <div className="space-y-4">
                {/* Code display */}
                <div className="flex items-center gap-3">
                  <span className="text-2xl font-mono tracking-widest font-bold text-foreground">
                    {joinCode.code}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 shrink-0"
                    onClick={handleCopyCode}
                    aria-label="Copy join code"
                  >
                    {codeCopied ? (
                      <Check className="size-4 text-green-600" />
                    ) : (
                      <Copy className="size-4" />
                    )}
                  </Button>
                </div>

                {/* Usage count */}
                <p className="text-xs text-muted-foreground">
                  Used by{" "}
                  <span className="font-medium text-foreground">{joinCode.usedCount}</span>{" "}
                  {joinCode.usedCount === 1 ? "student" : "students"}
                  {joinCode.maxUses != null ? ` / ${joinCode.maxUses} max` : ""}
                </p>

                {/* Action buttons */}
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleCopyShareLink}
                    disabled={codeLoading}
                  >
                    {shareLinkCopied ? (
                      <>
                        <Check className="mr-2 size-4 text-green-600" />
                        Copied!
                      </>
                    ) : (
                      <>
                        <LinkIcon className="mr-2 size-4" />
                        Copy Share Link
                      </>
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleGenerateCode}
                    disabled={codeLoading}
                  >
                    <RefreshCw className="mr-2 size-4" />
                    Regenerate
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleDisableCode}
                    disabled={codeLoading}
                    className="text-destructive hover:text-destructive"
                  >
                    <XCircle className="mr-2 size-4" />
                    Disable
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">No active join code.</p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleGenerateCode}
                  disabled={codeLoading}
                >
                  {codeLoading ? (
                    <RefreshCw className="mr-2 size-4 animate-spin" />
                  ) : (
                    <LinkIcon className="mr-2 size-4" />
                  )}
                  Generate Code
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {curriculum ? (
        <ClassPacingPanel
          classId={classId}
          classStartsAt={classData.startsAt ?? null}
        />
      ) : null}

      <ClassAnnouncementsSection
        classId={classId}
        currentUserId={currentUserId}
        canCompose={canManageAnnouncements}
        isOrgAdmin={announcementsIsOrgAdmin}
      />

      {curriculum && teksUnitOptions.length > 0 ? (
        <div id="teks">
          <TeksCoveragePanel classId={classId} units={teksUnitOptions} />
        </div>
      ) : null}

      {/* Unit Progress Section */}
      {unitProgress && unitProgress.length > 0 && (
        <div>
          <h2 className="text-base font-semibold text-foreground mb-3">Unit Progress</h2>
          <div className="space-y-2">
            {unitProgress.map((unit) => (
              <div
                key={unit.id}
                className="flex items-center gap-4 rounded-lg border border-border bg-card p-3"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                  {unit.order}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between mb-1">
                    <Link
                      href={`/curriculum/manage/classes/${classId}/units/${unit.id}`}
                      className="text-sm font-medium text-foreground truncate hover:text-primary hover:underline"
                    >
                      {unit.name}
                    </Link>
                    <span className="shrink-0 ml-2 text-xs text-muted-foreground">
                      {unit.avgCompletionPercent}%
                    </span>
                  </div>
                  <Progress value={unit.avgCompletionPercent} className="h-1.5" />
                  <p className="mt-1 text-[10px] text-muted-foreground">
                    {unit.weekCount} {unit.weekCount === 1 ? "week" : "weeks"} · {unit.lessonCount} {unit.lessonCount === 1 ? "lesson" : "lessons"}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Section 5: Quick Links */}
      <div>
        <h2 className="text-base font-semibold text-foreground mb-3">Quick Links</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <QuickLinkCard
            icon={<Users className="size-4 text-muted-foreground" />}
            label="Manage Students"
            href={`/curriculum/manage/classes/${classId}/students`}
          />
          <QuickLinkCard
            icon={<BarChart3 className="size-4 text-muted-foreground" />}
            label="View Progress"
            href={`/curriculum/classes/${classId}`}
          />
          <QuickLinkCard
            icon={<BookOpen className="size-4 text-muted-foreground" />}
            label="Edit Lessons"
            href={`/curriculum/manage/classes/${classId}/lessons`}
          />
          {curriculum ? (
            <div className="flex flex-col justify-center rounded-xl border border-border bg-card p-4 shadow-sm">
              <div className="mb-2 flex items-center gap-2 text-muted-foreground">
                <FileSpreadsheet className="size-4" />
                <span className="text-xs font-medium uppercase tracking-wide">
                  Gradebook
                </span>
              </div>
              <ExportGradesDialog
                classId={classId}
                trigger={
                  <Button type="button" variant="secondary" size="sm" className="w-full">
                    <Download className="mr-2 size-4" />
                    Export grades
                  </Button>
                }
              />
            </div>
          ) : null}
        </div>
      </div>

      {/* Edit Class Dialog */}
      <ClassUpsertDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        editingClass={classData}
        onSuccess={handleEditSuccess}
      />
    </div>
  );
}

// ---- Sub-components ---------------------------------------------------------

function StatCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <Card>
      <CardContent className="pt-5">
        <div className="flex items-center gap-2 mb-1">
          {icon}
          <span className="text-xs text-muted-foreground">{label}</span>
        </div>
        <p className="text-2xl font-bold text-foreground">{value}</p>
      </CardContent>
    </Card>
  );
}

function QuickLinkCard({
  icon,
  label,
  href,
}: {
  icon: React.ReactNode;
  label: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-center justify-between border border-border rounded-lg p-3 hover:bg-muted transition-colors"
    >
      <div className="flex items-center gap-2">
        {icon}
        <span className="text-sm font-medium text-foreground">{label}</span>
      </div>
      <ArrowRight className="size-4 text-muted-foreground shrink-0" />
    </Link>
  );
}
