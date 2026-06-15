"use client";

import {
  Award,
  BadgeCheck,
  BookText,
  BriefcaseBusiness,
  CheckCircle2,
  Code2,
  FolderKanban,
  GraduationCap,
  HandHeart,
  Languages,
  ListTree,
  PanelLeftClose,
  PanelLeftOpen,
  Trophy,
  UserRound,
  Users,
} from "lucide-react";
import { Flex, Text, View } from "@instructure/ui";
import type { CvBuilderSectionId } from "@thorneai/types/cv";
import type { ComponentType } from "react";
import { cn } from "@/lib/utils";

export type BuilderSectionId = CvBuilderSectionId;

export interface BuilderSectionMeta {
  id: BuilderSectionId;
  label: string;
  completed: boolean;
  itemCount?: number;
  completionPercent: number;
}

interface CVBuilderSectionNavProps {
  sections: BuilderSectionMeta[];
  activeSection: BuilderSectionId;
  onSectionChange: (section: BuilderSectionId) => void;
  /**
   * When true, the rail collapses to a 56px-wide icon-only column. The toggle
   * button stays visible at the top of the rail so the user can re-expand.
   */
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
}

const SECTION_ICONS: Record<BuilderSectionId, ComponentType<{ className?: string }>> = {
  contact: UserRound,
  summary: BadgeCheck,
  experience: BriefcaseBusiness,
  education: GraduationCap,
  skills: Code2,
  projects: FolderKanban,
  certifications: Award,
  languages: Languages,
  achievements: Trophy,
  publications: BookText,
  volunteer: HandHeart,
  references: Users,
  additional: ListTree,
};

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 100) return 100;
  return Math.round(value);
}

export function CVBuilderSectionNav({
  sections,
  activeSection,
  onSectionChange,
  collapsed = false,
  onToggleCollapsed,
}: CVBuilderSectionNavProps) {
  return (
    <View
      as="div"
      height="100%"
      padding="xx-small"
      overflowY="auto"
    >
      {onToggleCollapsed ? (
        <Flex
          direction="row"
          justifyItems={collapsed ? "center" : "end"}
          margin="0 0 xx-small 0"
        >
          <button
            type="button"
            onClick={onToggleCollapsed}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
            title={collapsed ? "Expand sections" : "Collapse sections"}
            aria-label={collapsed ? "Expand sections" : "Collapse sections"}
            aria-pressed={collapsed}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </Flex>
      ) : null}
      <div className="flex flex-col gap-1">
        {sections.map((section) => {
          const Icon = SECTION_ICONS[section.id];
          const isActive = section.id === activeSection;
          const percent = clampPercent(section.completionPercent);
          if (collapsed) {
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => onSectionChange(section.id)}
                title={`${section.label} - ${section.completed ? "Complete" : `${percent}%`}`}
                aria-label={`${section.label} (${section.completed ? "complete" : `${percent}% complete`})`}
                aria-current={isActive ? "true" : undefined}
                className={cn(
                  "relative flex h-10 w-10 items-center justify-center self-center rounded-md transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700",
                  isActive
                    ? "bg-neutral-900 text-white"
                    : "bg-white text-neutral-600 hover:bg-neutral-100",
                )}
              >
                <Icon className={cn("h-4 w-4", isActive ? "text-white" : "text-neutral-500")} />
                {section.completed ? (
                  <span
                    aria-hidden="true"
                    className="absolute -right-0.5 -top-0.5 flex h-3 w-3 items-center justify-center rounded-full bg-white"
                  >
                    <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                  </span>
                ) : null}
              </button>
            );
          }
          return (
            <button
              key={section.id}
              type="button"
              onClick={() => onSectionChange(section.id)}
              className={cn(
                "flex w-full items-center justify-between rounded-md px-3 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700",
                isActive
                  ? "bg-neutral-900 text-white"
                  : "bg-white text-neutral-600 hover:bg-neutral-50",
              )}
            >
              <span className="flex items-center gap-2">
                <Icon className={cn("h-4 w-4", isActive ? "text-white" : "text-neutral-500")} />
                <Text
                  size="small"
                  weight="bold"
                  color={isActive ? "primary-inverse" : "secondary"}
                >
                  {section.label}
                </Text>
              </span>
              <span className="flex items-center">
                {section.completed ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                ) : (
                  <span className="text-xs text-neutral-400">{percent}%</span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </View>
  );
}
