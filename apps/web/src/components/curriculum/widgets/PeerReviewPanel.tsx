"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Users,
  BookOpen,
  Target,
  ClipboardList,
  FileText,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Star,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { Button, Pill, View } from "@instructure/ui";
import { cn } from "@/lib/utils";
import { FeedbackForm, type FeedbackPayload } from "./FeedbackForm";

// Thin horizontal divider replacing shadcn's <Separator />
function Separator() {
  return (
    <View
      as="hr"
      margin="none"
      borderWidth="small none none none"
      borderColor="primary"
    />
  );
}

// ---------------------------------------------------------------------------
// Types (matching the GET /mine API response)
// ---------------------------------------------------------------------------

interface PartnerUser {
  id: string;
  name: string | null;
  email?: string;
}

interface RevieweeWorkspace {
  journalContent: unknown;
  assessmentResponses: unknown;
  goalPlanData: unknown;
  careerSearchHistory: unknown;
  financialPlanData: unknown;
  activitySteps: unknown;
}

interface ReviewerAssignment {
  id: string;
  sharedItemType: string;
  feedback: FeedbackPayload | null;
  submittedAt: string | null;
  createdAt: string;
  reviewee: PartnerUser;
  revieweeWorkspace: RevieweeWorkspace | null;
}

interface RevieweeAssignment {
  id: string;
  sharedItemType: string;
  feedback: FeedbackPayload | null;
  submittedAt: string | null;
  createdAt: string;
  reviewer: { id: string; name: string | null };
}

interface PeerReviewData {
  asReviewer: ReviewerAssignment[];
  asReviewee: RevieweeAssignment[];
}

interface PeerReviewPanelProps {
  classId: string;
  lessonId: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ITEM_META: Record<string, { label: string; icon: React.ElementType }> = {
  journal: { label: "Journal Entry", icon: BookOpen },
  goal_plan: { label: "Goal Plan", icon: Target },
  assessment: { label: "Self-Assessment", icon: ClipboardList },
  cv: { label: "Resume Draft", icon: FileText },
};

function getItemMeta(type: string) {
  return ITEM_META[type] ?? { label: type, icon: FileText };
}

/** Derive status from the reviewer assignment + whether reviewer submitted back */
function getStatus(
  assignment: ReviewerAssignment,
  asReviewee: RevieweeAssignment[],
): "pending" | "submitted" | "feedback_received" {
  if (!assignment.submittedAt) return "pending";
  // Check if the other party (as our reviewee) has also submitted on us
  const reciprocal = asReviewee.find((a) => a.reviewer.id === assignment.reviewee.id);
  if (reciprocal?.submittedAt) return "feedback_received";
  return "submitted";
}

function StatusBadge({ status }: { status: "pending" | "submitted" | "feedback_received" }) {
  if (status === "pending") {
    return <Pill color="warning">Pending</Pill>;
  }
  if (status === "submitted") {
    return <Pill color="info">Submitted</Pill>;
  }
  return <Pill color="success">Feedback Received</Pill>;
}

// ---------------------------------------------------------------------------
// Read-only workspace content renderers
// ---------------------------------------------------------------------------

function ReadOnlyJournal({ content }: { content: unknown }) {
  // Store the component in a wrapper object — if you pass a function directly
  // to setState, React treats it as an updater fn and calls it immediately.
  const [viewer, setViewer] = useState<{
    Component: React.ComponentType<{ content: unknown[]; className?: string }>;
  } | null>(null);

  useEffect(() => {
    import("@/components/curriculum/editor/CurriculumViewer")
      .then((mod) => setViewer({ Component: mod.default }))
      .catch(() => setViewer(null));
  }, []);

  const PlateViewer = viewer?.Component ?? null;

  // Plate.js content must be an array of nodes
  const nodes = Array.isArray(content) ? content : null;

  if (!nodes) {
    return (
      <p className="text-sm italic text-muted-foreground">No journal content shared.</p>
    );
  }

  if (!PlateViewer) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Loading content…
      </div>
    );
  }

  return (
    <div className="prose prose-sm max-w-none dark:prose-invert pointer-events-none select-text">
      <PlateViewer content={nodes} />
    </div>
  );
}

function ReadOnlyGoalPlan({ data }: { data: unknown }) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return <p className="text-sm italic text-muted-foreground">No goal plan shared.</p>;
  }

  const plan = data as Record<string, unknown>;
  const title = typeof plan.title === "string" ? plan.title : "Untitled Plan";
  const milestones = Array.isArray(plan.milestones) ? plan.milestones : [];
  const sections = Array.isArray(plan.sections) ? plan.sections : [];

  return (
    <div className="space-y-4">
      <p className="text-sm font-semibold text-foreground">{title}</p>

      {sections.length > 0 && (
        <div className="space-y-3">
          {sections.map((sec: unknown, i: number) => {
            if (!sec || typeof sec !== "object") return null;
            const s = sec as Record<string, unknown>;
            return (
              <div key={i} className="space-y-1">
                {typeof s.label === "string" && (
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {s.label}
                  </p>
                )}
                {typeof s.value === "string" && (
                  <p className="text-sm text-foreground">{s.value}</p>
                )}
                {Array.isArray(s.value) && (
                  <ul className="ml-4 list-disc space-y-0.5">
                    {(s.value as unknown[]).map((item, j) => (
                      <li key={j} className="text-sm text-foreground">
                        {String(item)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      {milestones.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Milestones
          </p>
          <div className="space-y-1.5">
            {milestones.map((m: unknown, i: number) => {
              if (!m || typeof m !== "object") return null;
              const milestone = m as Record<string, unknown>;
              return (
                <div key={i} className="flex items-center gap-2">
                  <div
                    className={cn(
                      "h-4 w-4 flex-shrink-0 rounded-full border-2",
                      milestone.completed
                        ? "border-emerald-500 bg-emerald-500"
                        : "border-muted-foreground/30 bg-transparent",
                    )}
                  />
                  <span
                    className={cn(
                      "text-sm",
                      milestone.completed
                        ? "text-muted-foreground line-through"
                        : "text-foreground",
                    )}
                  >
                    {typeof milestone.title === "string" ? milestone.title : "Untitled"}
                  </span>
                  {typeof milestone.dueDate === "string" && (
                    <span className="ml-auto text-xs text-muted-foreground">
                      {new Date(milestone.dueDate).toLocaleDateString()}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function ReadOnlyAssessment({ data }: { data: unknown }) {
  if (!data || typeof data !== "object") {
    return (
      <p className="text-sm italic text-muted-foreground">No assessment results shared.</p>
    );
  }

  // assessmentResponses is keyed by assessmentId → questionId → value
  const responses = data as Record<string, Record<string, unknown>>;
  const assessmentIds = Object.keys(responses);

  if (assessmentIds.length === 0) {
    return (
      <p className="text-sm italic text-muted-foreground">No responses recorded.</p>
    );
  }

  return (
    <div className="space-y-4">
      {assessmentIds.map((assessmentId) => {
        const questions = responses[assessmentId];
        const entries = Object.entries(questions ?? {});
        return (
          <div key={assessmentId} className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Assessment responses
            </p>
            <div className="space-y-1.5 rounded-lg border border-border bg-muted/30 p-3">
              {entries.map(([qId, value]) => (
                <div key={qId} className="flex items-start gap-2 text-sm">
                  <span className="shrink-0 font-mono text-xs text-muted-foreground">
                    {qId}
                  </span>
                  <span className="text-foreground">{String(value)}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ReadOnlyCv({ data }: { data: unknown }) {
  if (!data) {
    return <p className="text-sm italic text-muted-foreground">No resume draft shared.</p>;
  }
  return (
    <div className="rounded-lg border border-border bg-muted/30 p-3">
      <p className="text-xs text-muted-foreground">Resume preview not available in peer review.</p>
    </div>
  );
}

function WorkspaceContent({
  type,
  workspace,
}: {
  type: string;
  workspace: RevieweeWorkspace | null;
}) {
  if (!workspace) {
    return (
      <p className="text-sm italic text-muted-foreground">
        Your partner hasn&apos;t submitted this content yet.
      </p>
    );
  }

  if (type === "journal") return <ReadOnlyJournal content={workspace.journalContent} />;
  if (type === "goal_plan") return <ReadOnlyGoalPlan data={workspace.goalPlanData} />;
  if (type === "assessment")
    return <ReadOnlyAssessment data={workspace.assessmentResponses} />;
  if (type === "cv") return <ReadOnlyCv data={workspace.journalContent} />;

  return (
    <p className="text-sm italic text-muted-foreground">
      Unknown content type: {type}
    </p>
  );
}

// ---------------------------------------------------------------------------
// Received feedback display
// ---------------------------------------------------------------------------

function ReceivedFeedbackCard({ assignment }: { assignment: RevieweeAssignment }) {
  if (!assignment.submittedAt || !assignment.feedback) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-muted/20 px-4 py-3">
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">
            {assignment.reviewer.name ?? "Your reviewer"}
          </span>{" "}
          hasn&apos;t submitted feedback yet.
        </p>
      </div>
    );
  }

  const fb = assignment.feedback;

  return (
    <div className="space-y-3 rounded-lg border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-foreground">
          From {assignment.reviewer.name ?? "Anonymous"}
        </p>
        <div className="flex items-center gap-0.5">
          {[1, 2, 3, 4, 5].map((s) => (
            <Star
              key={s}
              className={cn(
                "h-4 w-4",
                s <= (fb.rating ?? 0)
                  ? "fill-amber-400 text-amber-400"
                  : "fill-muted text-muted-foreground/30",
              )}
            />
          ))}
        </div>
      </div>

      {fb.strengths && (
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Strengths
          </p>
          <p className="text-sm text-foreground">{fb.strengths}</p>
        </div>
      )}

      {fb.areasForImprovement && (
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Areas for improvement
          </p>
          <p className="text-sm text-foreground">{fb.areasForImprovement}</p>
        </div>
      )}

      {fb.suggestions && (
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Suggestions
          </p>
          <p className="text-sm text-foreground">{fb.suggestions}</p>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Single assignment card
// ---------------------------------------------------------------------------

function AssignmentCard({
  assignment,
  asReviewee,
  classId,
  onFeedbackSubmitted,
}: {
  assignment: ReviewerAssignment;
  asReviewee: RevieweeAssignment[];
  classId: string;
  onFeedbackSubmitted: (id: string, payload: FeedbackPayload) => void;
}) {
  const [contentExpanded, setContentExpanded] = useState(true);
  const status = getStatus(assignment, asReviewee);
  const meta = getItemMeta(assignment.sharedItemType);
  const Icon = meta.icon;

  // Find the corresponding asReviewee assignment for this partner
  const receivedFeedback = asReviewee.find(
    (a) => a.reviewer.id === assignment.reviewee.id,
  );

  async function handleSubmit(payload: FeedbackPayload) {
    const res = await fetch(
      `/api/curriculum/classes/${classId}/peer-reviews/${assignment.id}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ feedback: payload }),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error ?? "Failed to submit feedback");
    }
    onFeedbackSubmitted(assignment.id, payload);
  }

  const partnerName = assignment.reviewee.name ?? assignment.reviewee.email ?? "Partner";

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      {/* Card header */}
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10">
            <Icon className="h-4 w-4 text-primary" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">{partnerName}</p>
            <p className="text-xs text-muted-foreground">{meta.label}</p>
          </div>
        </div>
        <StatusBadge status={status} />
      </div>

      <Separator />

      {/* Partner's work */}
      <div className="px-4 py-3">
        <button
          type="button"
          onClick={() => setContentExpanded((v) => !v)}
          className="flex w-full items-center justify-between text-left"
        >
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {partnerName}&apos;s work
          </span>
          {contentExpanded ? (
            <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
          )}
        </button>

        {contentExpanded && (
          <div className="mt-3 rounded-lg border border-border/50 bg-muted/20 p-3">
            <WorkspaceContent
              type={assignment.sharedItemType}
              workspace={assignment.revieweeWorkspace}
            />
          </div>
        )}
      </div>

      <Separator />

      {/* Feedback section */}
      <div className="px-4 py-4">
        <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Your feedback
        </p>

        {assignment.submittedAt && assignment.feedback ? (
          // Already submitted — show read-only summary
          <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-900/40 dark:bg-emerald-950/10">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span className="text-sm font-medium text-emerald-800 dark:text-emerald-300">
                  Submitted
                </span>
              </div>
              <div className="flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    className={cn(
                      "h-3.5 w-3.5",
                      s <= (assignment.feedback?.rating ?? 0)
                        ? "fill-amber-400 text-amber-400"
                        : "fill-muted text-muted-foreground/30",
                    )}
                  />
                ))}
              </div>
            </div>
            {assignment.feedback.strengths && (
              <p className="text-xs text-emerald-700/80 dark:text-emerald-400/70">
                <span className="font-medium">Strengths:</span>{" "}
                {assignment.feedback.strengths}
              </p>
            )}
          </div>
        ) : (
          <FeedbackForm onSubmit={handleSubmit} />
        )}
      </div>

      {/* Received feedback (only shown when partner has submitted) */}
      {receivedFeedback && (
        <>
          <Separator />
          <div className="px-4 py-4">
            <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Feedback received
            </p>
            <ReceivedFeedbackCard assignment={receivedFeedback} />
          </div>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// PeerReviewPanel — main widget
// ---------------------------------------------------------------------------

export function PeerReviewPanel({ classId, lessonId }: PeerReviewPanelProps) {
  const [data, setData] = useState<PeerReviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/curriculum/classes/${classId}/lessons/${lessonId}/peer-reviews/mine`,
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error ?? "Failed to load peer review");
      }
      const json = await res.json();
      setData(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, [classId, lessonId]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  // Optimistically update local state after feedback submission
  const handleFeedbackSubmitted = useCallback(
    (assignmentId: string, payload: FeedbackPayload) => {
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          asReviewer: prev.asReviewer.map((a) =>
            a.id === assignmentId
              ? { ...a, feedback: payload, submittedAt: new Date().toISOString() }
              : a,
          ),
        };
      });
    },
    [],
  );

  // ── Loading ──
  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-10 text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="text-sm">Loading peer review…</span>
      </div>
    );
  }

  // ── Error ──
  if (error) {
    return (
      <div className="flex flex-col items-center gap-3 py-10 text-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10">
          <AlertCircle className="h-5 w-5 text-destructive" />
        </div>
        <p className="text-sm text-muted-foreground">{error}</p>
        <Button color="secondary" size="small" onClick={fetchData}>
          Retry
        </Button>
      </div>
    );
  }

  // ── No assignments ──
  if (!data || (data.asReviewer.length === 0 && data.asReviewee.length === 0)) {
    return (
      <div className="flex flex-col items-center gap-3 py-10 text-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted">
          <Users className="h-5 w-5 text-muted-foreground" />
        </div>
        <div>
          <p className="text-sm font-medium text-foreground">No peer reviews yet</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Your teacher hasn&apos;t assigned peer reviews for this lesson.
          </p>
        </div>
      </div>
    );
  }

  // ── Summary counts ──
  const pendingCount = data.asReviewer.filter((a) => !a.submittedAt).length;
  const submittedCount = data.asReviewer.filter((a) => !!a.submittedAt).length;

  return (
    <div className="space-y-4">
      {/* Panel header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
            <Users className="h-4 w-4 text-primary" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">Peer Review</h3>
            <p className="text-xs text-muted-foreground">
              {pendingCount > 0
                ? `${pendingCount} pending · ${submittedCount} submitted`
                : `${submittedCount} submitted`}
            </p>
          </div>
        </div>
      </div>

      {/* Assignment cards */}
      {data.asReviewer.length > 0 && (
        <div className="space-y-4">
          {data.asReviewer.map((assignment) => (
            <AssignmentCard
              key={assignment.id}
              assignment={assignment}
              asReviewee={data.asReviewee}
              classId={classId}
              onFeedbackSubmitted={handleFeedbackSubmitted}
            />
          ))}
        </div>
      )}

      {/* Orphan reviewee assignments (where I'm being reviewed but not assigned to review back) */}
      {data.asReviewee
        .filter((a) => !data.asReviewer.some((r) => r.reviewee.id === a.reviewer.id))
        .map((assignment) => (
          <div
            key={assignment.id}
            className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
          >
            <div className="flex items-center gap-3 px-4 py-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                <Users className="h-4 w-4 text-muted-foreground" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">
                  {assignment.reviewer.name ?? "A classmate"} reviewed your work
                </p>
                <p className="text-xs text-muted-foreground">
                  {getItemMeta(assignment.sharedItemType).label}
                </p>
              </div>
            </div>
            <Separator />
            <div className="px-4 py-4">
              <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Feedback received
              </p>
              <ReceivedFeedbackCard assignment={assignment} />
            </div>
          </div>
        ))}
    </div>
  );
}
