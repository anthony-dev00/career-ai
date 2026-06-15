"use client";

import { useState } from "react";
import { Pill, Button, Menu, ScreenReaderContent, View } from "@instructure/ui";
import {
  FileText,
  Mic,
  Briefcase,
  BookOpen,
  MessageSquare,
  BarChart2,
  Star,
  MoreHorizontal,
  Trash2,
  GripVertical,
  ClipboardList,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { PortfolioItem, PortfolioItemType } from "@/lib/portfolio/types";

// ─── Type metadata ─────────────────────────────────────────

const TYPE_META: Record<
  PortfolioItemType,
  { label: string; icon: React.ElementType; color: string }
> = {
  JOURNAL_ENTRY: { label: "Journal Entry", icon: BookOpen, color: "text-emerald-600 bg-emerald-50" },
  CAREER_PLAN: { label: "Career Plan", icon: Briefcase, color: "text-blue-600 bg-blue-50" },
  CV_DRAFT: { label: "Resume", icon: FileText, color: "text-violet-600 bg-violet-50" },
  SPEECH_RECORDING: { label: "Speech", icon: Mic, color: "text-rose-600 bg-rose-50" },
  INTERVIEW_TRANSCRIPT: { label: "Interview", icon: MessageSquare, color: "text-amber-600 bg-amber-50" },
  SIMULATION_DEBRIEF: { label: "Simulation", icon: BarChart2, color: "text-cyan-600 bg-cyan-50" },
  SELF_ASSESSMENT: { label: "Self Assessment", icon: ClipboardList, color: "text-indigo-600 bg-indigo-50" },
  CUSTOM: { label: "Custom", icon: FileText, color: "text-slate-600 bg-slate-50" },
};

// ─── Props ────────────────────────────────────────────────

interface PortfolioItemCardProps {
  item: PortfolioItem;
  isDragging?: boolean;
  dragHandleProps?: React.HTMLAttributes<HTMLDivElement>;
  onRemove?: (id: string) => void;
  onToggleFeatured?: (id: string, featured: boolean) => void;
  readOnly?: boolean;
}

export function PortfolioItemCard({
  item,
  isDragging,
  dragHandleProps,
  onRemove,
  onToggleFeatured,
  readOnly = false,
}: PortfolioItemCardProps) {
  const [removing, setRemoving] = useState(false);
  const meta = TYPE_META[item.itemType] ?? TYPE_META.CUSTOM;
  const Icon = meta.icon;

  const handleRemove = async () => {
    if (!onRemove) return;
    setRemoving(true);
    try {
      await onRemove(item.id);
    } catch (error) {
      setRemoving(false);
      throw error;
    }
  };

  return (
    <View
      as="div"
      display="block"
      background="primary"
      borderRadius="large"
      borderWidth="small"
      shadow={isDragging ? "above" : "resting"}
      className={cn(
        "group relative flex flex-col",
        isDragging && "ring-2 ring-blue-400/30 opacity-80",
        item.featured && "ring-1 ring-amber-300"
      )}
    >
      <div className="flex flex-row items-start gap-3 px-4 pb-2 pt-4">
        {/* Drag handle */}
        {!readOnly && (
          <div
            {...dragHandleProps}
            className="mt-0.5 cursor-grab text-slate-400 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity"
            aria-label="Drag to reorder"
          >
            <GripVertical className="h-4 w-4" />
          </div>
        )}

        {/* Type icon */}
        <div className={cn("rounded-lg p-1.5 shrink-0", meta.color)}>
          <Icon className="h-4 w-4" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[14px] font-semibold text-slate-700 truncate">
              {item.title}
            </span>
            {item.featured && <Pill color="warning">Featured</Pill>}
          </div>
          <div className="mt-1">
            <Pill>{meta.label}</Pill>
          </div>
        </div>

        {/* Actions menu */}
        {!readOnly && (
          <div className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity shrink-0">
            <Menu
              trigger={
                <Button
                  withBackground={false}
                  size="small"
                  renderIcon={<MoreHorizontal className="h-4 w-4" />}
                >
                  <ScreenReaderContent>Open actions for {item.title}</ScreenReaderContent>
                </Button>
              }
            >
              <Menu.Item onClick={() => onToggleFeatured?.(item.id, !item.featured)}>
                <Star className="h-4 w-4 mr-2 inline" />
                {item.featured ? "Unfeature" : "Mark as Featured"}
              </Menu.Item>
              <Menu.Item onClick={handleRemove} disabled={removing}>
                <Trash2 className="h-4 w-4 mr-2 inline" />
                Remove
              </Menu.Item>
            </Menu>
          </div>
        )}
      </div>

      <div className="px-4 pb-2 flex-1">
        {item.description && (
          <p className="text-[12px] text-slate-500 line-clamp-2">{item.description}</p>
        )}
        {item.previewSnippet && (
          <p className="mt-2 text-[12px] text-slate-600 italic line-clamp-3 border-l-2 border-slate-200 pl-2">
            {item.previewSnippet}
          </p>
        )}
      </div>

      {item.sourceScore != null && (
        <div className="px-4 pb-3 pt-0">
          <div className="flex items-center gap-1.5">
            <BarChart2 className="h-3 w-3 text-slate-400" />
            <span className="text-[12px] text-slate-500">
              Score:{" "}
              <span className="font-medium text-slate-700">
                {item.sourceScore.toFixed(0)}%
              </span>
            </span>
          </div>
        </div>
      )}
    </View>
  );
}
