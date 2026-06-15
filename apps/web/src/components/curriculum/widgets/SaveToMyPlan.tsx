"use client";

import * as React from "react";
import { BookmarkPlus, ChevronRight, FolderOpen, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button, ScreenReaderContent } from "@instructure/ui";
// TODO: InstUI — Dialog/RadioGroup/ScrollArea have no direct mappings in the
// migration cheat sheet (InstUI Modal/RadioInputGroup/View+overflow are
// candidates but require behavioral verification); leaving shadcn primitives
// for now.
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { useLessonWorkspace } from "@/components/providers/lesson-workspace-provider";
import type { CareerSerialized } from "@/lib/career/types";
import type {
  GoalPlan,
  GoalPlanSection,
  ListGoalPlanSection,
  GoalPlanListItem,
} from "@thorneai/types/curriculum";
import { createId } from "@/components/curriculum/widgets/goal-plan-builder/utils";
import { GOAL_PLAN_TEMPLATES } from "@/components/curriculum/widgets/goal-plan-builder/templates";

// ─── Constants ────────────────────────────────────────────────────────────────

const CAREER_EXPLORATION_TEMPLATE_TYPE = "career-exploration";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatCareerEntry(career: CareerSerialized): string {
  const salary = career.medianSalary
    ? new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
      }).format(career.medianSalary)
    : null;

  const parts: string[] = [career.title];
  if (salary) parts.push(`${salary} median`);
  if (career.educationTypical) parts.push(career.educationTypical);
  if (career.onetCode) parts.push(`O*NET: ${career.onetCode}`);

  return parts.join(" · ");
}

function isListSection(section: GoalPlanSection): section is ListGoalPlanSection {
  return section.type === "list";
}

/** Build a correctly-typed ListGoalPlanSection with a new value array. */
function makeListSection(
  base: ListGoalPlanSection,
  value: GoalPlanListItem[],
): ListGoalPlanSection {
  return { type: "list", id: base.id, label: base.label, value };
}

/**
 * Find the best list section to append a career entry to.
 * Priority: label contains "career" → first list section → null.
 */
function findTargetSection(plan: GoalPlan): ListGoalPlanSection | null {
  const listSections = plan.sections.filter(isListSection);
  return (
    listSections.find((s) => s.label.toLowerCase().includes("career")) ??
    listSections[0] ??
    null
  );
}

/**
 * Append a career entry to a list section as a GoalPlanListItem, avoiding duplicates.
 * Returns the updated plan, or null if the career title is already present.
 */
function appendCareerToSection(
  plan: GoalPlan,
  section: ListGoalPlanSection,
  entryText: string,
): GoalPlan | null {
  const careerTitle = entryText.split(" · ")[0];
  if (section.value.some((item) => item.text.startsWith(careerTitle))) return null;

  const newItem: GoalPlanListItem = { id: createId(), text: entryText };
  const updatedSection = makeListSection(section, [...section.value, newItem]);

  const updatedSections: GoalPlanSection[] = plan.sections.map((s) =>
    s.id === section.id ? updatedSection : s,
  );

  return { ...plan, sections: updatedSections, lastUpdated: new Date().toISOString() };
}

/**
 * Bootstrap a new Career Exploration plan from its template,
 * with the first career entry pre-populated.
 */
function createCareerExplorationPlan(firstEntryText: string): GoalPlan {
  const template = GOAL_PLAN_TEMPLATES.find(
    (t) => t.templateType === CAREER_EXPLORATION_TEMPLATE_TYPE,
  );
  const base = template ?? GOAL_PLAN_TEMPLATES[0];

  // Assign IDs first — keep original value shapes intact
  const sections: GoalPlanSection[] = base.defaultSections.map((s) => ({
    ...s,
    id: createId(),
  })) as GoalPlanSection[];

  // Find the section to seed
  const targetIdx = sections.findIndex(
    (s) => s.type === "list" && s.label.toLowerCase().includes("career"),
  );
  const seedIdx =
    targetIdx !== -1 ? targetIdx : sections.findIndex((s) => s.type === "list");

  if (seedIdx !== -1) {
    const seed = sections[seedIdx];
    if (seed.type === "list") {
      const newItem: GoalPlanListItem = { id: createId(), text: firstEntryText };
      // Reconstruct explicitly so TS keeps the discriminant
      sections[seedIdx] = makeListSection(seed, [newItem]);
    }
  }

  return {
    templateType: base.templateType,
    title: template ? "My Career Exploration Plan" : "My Career Goal Plan",
    sections,
    milestones: (base.defaultMilestones ?? []).map((m) => ({
      ...m,
      id: createId(),
    })),
    lastUpdated: new Date().toISOString(),
  };
}

// ─── Sub-components ───────────────────────────────────────────────────────────

interface SectionPickerProps {
  plan: GoalPlan;
  selectedSectionId: string;
  onSelect: (id: string) => void;
}

function SectionPicker({ plan, selectedSectionId, onSelect }: SectionPickerProps) {
  const listSections = plan.sections.filter(isListSection);

  if (listSections.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        This plan has no list sections to add careers to.
      </p>
    );
  }

  return (
    <RadioGroup value={selectedSectionId} onValueChange={onSelect} className="gap-2">
      {listSections.map((section) => (
        <div
          key={section.id}
          className={cn(
            "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
            selectedSectionId === section.id
              ? "border-primary bg-primary/5"
              : "border-border hover:border-primary/40 hover:bg-muted/30",
          )}
          onClick={() => onSelect(section.id)}
        >
          <RadioGroupItem value={section.id} id={section.id} className="mt-0.5" />
          <Label htmlFor={section.id} className="cursor-pointer space-y-1">
            <span className="text-sm font-medium text-foreground">{section.label}</span>
            <span className="block text-xs text-muted-foreground">
              {section.value.length === 0
                ? "Empty"
                : `${section.value.length} item${section.value.length === 1 ? "" : "s"} already`}
            </span>
          </Label>
        </div>
      ))}
    </RadioGroup>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export interface SaveToMyPlanProps {
  career: CareerSerialized;
  /** Render variant — "button" (default) renders a full button; "icon" renders icon-only */
  variant?: "button" | "icon";
  className?: string;
}

export function SaveToMyPlan({
  career,
  variant = "button",
  className: _className,
}: SaveToMyPlanProps) {
  const { workspace, isLoading, saveGoalPlanImmediate } = useLessonWorkspace();

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [selectedSectionId, setSelectedSectionId] = React.useState<string>("");

  const currentPlan = workspace.goalPlanData ?? null;
  const listSections = React.useMemo(
    () => (currentPlan ? currentPlan.sections.filter(isListSection) : []),
    [currentPlan],
  );

  // Auto-select the best section when the picker dialog opens
  React.useEffect(() => {
    if (dialogOpen && currentPlan && listSections.length > 0) {
      const best = findTargetSection(currentPlan);
      if (best) setSelectedSectionId(best.id);
    }
  }, [dialogOpen, currentPlan, listSections]);

  const entry = React.useMemo(() => formatCareerEntry(career), [career]);

  // ── Handlers ────────────────────────────────────────────────────────────

  async function handleClick() {
    if (isLoading || isSaving) return;

    if (!currentPlan) {
      setDialogOpen(true);
      return;
    }

    if (listSections.length === 0) {
      toast.error("Your current plan has no list sections to add careers to.");
      return;
    }

    // Single list section → auto-add without opening dialog
    if (listSections.length === 1) {
      const updated = appendCareerToSection(currentPlan, listSections[0], entry);
      if (!updated) {
        toast.info(`${career.title} is already in your plan.`);
        return;
      }
      setIsSaving(true);
      try {
        await saveGoalPlanImmediate(updated);
        toast.success(`${career.title} saved to your ${currentPlan.title}.`);
      } catch {
        toast.error("Failed to save. Please try again.");
      } finally {
        setIsSaving(false);
      }
      return;
    }

    // Multiple list sections → open section picker
    setDialogOpen(true);
  }

  async function handleConfirmSave() {
    setIsSaving(true);
    try {
      // No plan → create Career Exploration plan
      if (!currentPlan) {
        const newPlan = createCareerExplorationPlan(entry);
        await saveGoalPlanImmediate(newPlan);
        toast.success(`${career.title} saved to your Career Exploration Plan.`);
        setDialogOpen(false);
        return;
      }

      // Section picker confirmation
      const section = currentPlan.sections
        .filter(isListSection)
        .find((s) => s.id === selectedSectionId);

      if (!section) {
        toast.error("Please select a section.");
        return;
      }

      const updated = appendCareerToSection(currentPlan, section, entry);
      if (!updated) {
        toast.info(`${career.title} is already in your plan.`);
        setDialogOpen(false);
        return;
      }

      await saveGoalPlanImmediate(updated);
      toast.success(`${career.title} saved to your ${currentPlan.title}.`);
      setDialogOpen(false);
    } catch {
      toast.error("Failed to save. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  // ── Render ───────────────────────────────────────────────────────────────

  const dialogMode: "create" | "pick-section" = !currentPlan ? "create" : "pick-section";

  return (
    <>
      {variant === "icon" ? (
        <Button
          color="secondary"
          size="small"
          onClick={handleClick}
          interaction={isLoading || isSaving ? "disabled" : "enabled"}
          title="Save to My Plan"
          aria-label="Save to My Plan"
          renderIcon={<BookmarkPlus className="h-3.5 w-3.5" />}
        >
          <ScreenReaderContent>Save to My Plan</ScreenReaderContent>
        </Button>
      ) : (
        <Button
          color="secondary"
          size="small"
          onClick={handleClick}
          interaction={isLoading || isSaving ? "disabled" : "enabled"}
          renderIcon={<BookmarkPlus className="h-3.5 w-3.5" />}
        >
          Save to My Plan
        </Button>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          {dialogMode === "create" ? (
            <>
              <DialogHeader>
                <div className="mb-1 flex h-9 w-9 items-center justify-center rounded-full bg-primary/10">
                  <Sparkles className="h-4 w-4 text-primary" />
                </div>
                <DialogTitle>Start a Career Exploration Plan?</DialogTitle>
                <DialogDescription>
                  You don&apos;t have a Goal Builder plan yet. We&apos;ll create a{" "}
                  <span className="font-medium text-foreground">
                    Career Exploration Plan
                  </span>{" "}
                  and add{" "}
                  <span className="font-medium text-foreground">{career.title}</span> to
                  it.
                </DialogDescription>
              </DialogHeader>

              <div className="rounded-lg border bg-muted/40 p-3">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <FolderOpen className="h-3.5 w-3.5 shrink-0" />
                  <span>Career Exploration Plan</span>
                  <ChevronRight className="h-3 w-3 shrink-0" />
                  <span className="truncate font-medium text-foreground">
                    {career.title}
                  </span>
                </div>
              </div>

              <DialogFooter className="gap-2 sm:gap-0">
                <Button
                  color="secondary"
                  withBackground={false}
                  size="small"
                  onClick={() => setDialogOpen(false)}
                  interaction={isSaving ? "disabled" : "enabled"}
                >
                  Cancel
                </Button>
                <Button
                  color="primary"
                  size="small"
                  onClick={handleConfirmSave}
                  interaction={isSaving ? "disabled" : "enabled"}
                  renderIcon={<Plus className="h-3.5 w-3.5" />}
                >
                  Create plan & save
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <div className="mb-1 flex h-9 w-9 items-center justify-center rounded-full bg-primary/10">
                  <BookmarkPlus className="h-4 w-4 text-primary" />
                </div>
                <DialogTitle>Choose a section</DialogTitle>
                <DialogDescription>
                  Where in your{" "}
                  <span className="font-medium text-foreground">
                    {currentPlan?.title}
                  </span>{" "}
                  should{" "}
                  <span className="font-medium text-foreground">{career.title}</span>{" "}
                  be added?
                </DialogDescription>
              </DialogHeader>

              <ScrollArea className="max-h-64">
                <div className="pr-1">
                  {listSections.length > 0 ? (
                    <SectionPicker
                      plan={currentPlan!}
                      selectedSectionId={selectedSectionId}
                      onSelect={setSelectedSectionId}
                    />
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No list sections available in this plan.
                    </p>
                  )}
                </div>
              </ScrollArea>

              <DialogFooter className="gap-2 sm:gap-0">
                <Button
                  color="secondary"
                  withBackground={false}
                  size="small"
                  onClick={() => setDialogOpen(false)}
                  interaction={isSaving ? "disabled" : "enabled"}
                >
                  Cancel
                </Button>
                <Button
                  color="primary"
                  size="small"
                  onClick={handleConfirmSave}
                  interaction={
                    isSaving || !selectedSectionId ? "disabled" : "enabled"
                  }
                  renderIcon={<BookmarkPlus className="h-3.5 w-3.5" />}
                >
                  Save to plan
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
