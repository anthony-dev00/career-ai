"use client";

import { TextInput, Checkbox, Pill, Button, IconButton } from "@instructure/ui";
import { playToggle } from "@/lib/sound";
import { Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ChecklistItem } from "./types";
import { createId, daysUntilDate } from "./utils";

interface ActionItemsProps {
  items: ChecklistItem[];
  onItemsChange: (items: ChecklistItem[]) => void;
}

function actionItemStatus(
  item: ChecklistItem,
): { label: string; color: "primary" | "warning" | "danger" | "success" | "info" } {
  if (item.checked) return { label: "Done", color: "success" };
  if (!item.deadline) return { label: "No deadline", color: "primary" };

  const daysUntilDue = daysUntilDate(item.deadline);
  if (daysUntilDue === null) {
    return { label: "No deadline", color: "primary" };
  }

  if (daysUntilDue < 0) return { label: "Overdue", color: "danger" };
  if (daysUntilDue <= 3) return { label: "Due soon", color: "warning" };
  return { label: "On track", color: "info" };
}

export function ActionItems({ items, onItemsChange }: ActionItemsProps) {
  function addItem() {
    onItemsChange([...items, { id: createId(), text: "", checked: false }]);
  }

  function removeItem(id: string) {
    onItemsChange(items.filter((item) => item.id !== id));
  }

  function updateItem(id: string, updates: Partial<ChecklistItem>) {
    onItemsChange(items.map((item) => (item.id === id ? { ...item, ...updates } : item)));
  }

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-medium text-foreground">Action Items</h3>
      <div className="space-y-2">
        {items.map((item) => {
          const status = actionItemStatus(item);
          const hasValidDeadline =
            typeof item.deadline === "string" &&
            daysUntilDate(item.deadline) !== null;
          return (
            <div
              key={item.id}
              className={cn(
                "flex items-center gap-2 rounded-lg border border-border bg-card p-3",
                item.checked && "opacity-60",
              )}
            >
              <Checkbox
                label=""
                checked={item.checked}
                onChange={(e) => {
                  playToggle(e.target.checked);
                  updateItem(item.id, { checked: e.target.checked });
                }}
              />
              <div className={cn("flex-1", item.checked && "line-through")}>
                <TextInput
                  renderLabel=""
                  value={item.text}
                  onChange={(_, v) => updateItem(item.id, { text: v })}
                  placeholder="Action item..."
                />
              </div>
              {/* TODO: InstUI — TextInput does not support type="date"; using native input */}
              <input
                type="date"
                value={item.deadline ?? ""}
                onChange={(e) => updateItem(item.id, { deadline: e.target.value || undefined })}
                aria-label={`Deadline for "${item.text}"`}
                className="h-9 rounded border border-border bg-background px-2 text-sm"
              />
              {hasValidDeadline && (
                <Pill color={status.color}>{status.label}</Pill>
              )}
              <IconButton
                screenReaderLabel={`Remove action item "${item.text}"`}
                withBackground={false}
                withBorder={false}
                onClick={() => removeItem(item.id)}
              >
                <Trash2 className="h-4 w-4 text-muted-foreground" />
              </IconButton>
            </div>
          );
        })}
      </div>
      <Button
        color="secondary"
        size="small"
        onClick={addItem}
        renderIcon={<Plus className="h-4 w-4" />}
      >
        Add action item
      </Button>
    </div>
  );
}
