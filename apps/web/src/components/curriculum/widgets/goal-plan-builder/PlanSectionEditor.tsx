"use client";

import * as React from "react";
import { TextInput, TextArea, Checkbox, Button, IconButton } from "@instructure/ui";
import { playToggle } from "@/lib/sound";
import { Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { GoalPlanSectionType } from "@thorneai/types/curriculum";
import type {
  TextSectionValue,
  ListSectionValue,
  TimelineSectionValue,
  TimelineEntry,
  ChecklistSectionValue,
  ChecklistItem,
} from "./types";
import {
  createId,
  needsChecklistNormalization,
  needsListNormalization,
  needsTimelineNormalization,
  normalizeChecklistItems,
  normalizeListItems,
  normalizeTimelineEntries,
} from "./utils";

interface PlanSectionEditorProps {
  type: GoalPlanSectionType;
  value: unknown;
  onChange: (value: unknown) => void;
}

export function PlanSectionEditor({ type, value, onChange }: PlanSectionEditorProps) {
  switch (type) {
    case "text":
      return (
        <TextEditor
          value={typeof value === "string" ? value : ""}
          onChange={onChange}
        />
      );
    case "list":
      return (
        <ListEditor
          value={Array.isArray(value) ? (value as ListSectionValue) : []}
          onChange={onChange}
        />
      );
    case "timeline":
      return (
        <TimelineEditor
          value={Array.isArray(value) ? (value as TimelineSectionValue) : []}
          onChange={onChange}
        />
      );
    case "checklist": {
      const checklistValue = Array.isArray(value)
        ? (value as ChecklistSectionValue)
        : [];
      return <ChecklistEditor value={checklistValue} onChange={onChange} />;
    }
  }
}

function TextEditor({
  value,
  onChange,
}: {
  value: TextSectionValue;
  onChange: (v: unknown) => void;
}) {
  return (
    <TextArea
      label=""
      placeholder="Start typing..."
      value={value}
      onChange={(e) => onChange(e.target.value)}
      resize="vertical"
    />
  );
}

function ListEditor({
  value,
  onChange,
}: {
  value: ListSectionValue;
  onChange: (v: unknown) => void;
}) {
  const items = React.useMemo(() => normalizeListItems(value), [value]);

  React.useEffect(() => {
    if (needsListNormalization(value)) {
      onChange(items);
    }
  }, [items, onChange, value]);

  function addItem() {
    onChange([...items, { id: createId(), text: "" }]);
  }

  function removeItem(id: string) {
    onChange(items.filter((item) => item.id !== id));
  }

  function updateItem(id: string, text: string) {
    onChange(items.map((item) => (item.id === id ? { ...item, text } : item)));
  }

  return (
    <div className="space-y-2">
      {items.map((item, i) => (
        <div key={item.id} className="flex items-center gap-2">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-medium text-secondary-foreground">
            {i + 1}
          </div>
          <div className="flex-1">
            <TextInput
              renderLabel=""
              value={item.text}
              onChange={(_, v) => updateItem(item.id, v)}
              placeholder={`Item ${i + 1}`}
            />
          </div>
          <IconButton
            screenReaderLabel={`Remove item ${i + 1}`}
            withBackground={false}
            withBorder={false}
            onClick={() => removeItem(item.id)}
          >
            <Trash2 className="h-4 w-4 text-muted-foreground" />
          </IconButton>
        </div>
      ))}
      <Button color="secondary" size="small" onClick={addItem} renderIcon={<Plus className="h-4 w-4" />}>
        Add item
      </Button>
    </div>
  );
}

function TimelineEditor({
  value,
  onChange,
}: {
  value: TimelineSectionValue;
  onChange: (v: unknown) => void;
}) {
  const entries = React.useMemo(() => normalizeTimelineEntries(value), [value]);

  React.useEffect(() => {
    if (needsTimelineNormalization(value)) {
      onChange(entries);
    }
  }, [entries, onChange, value]);

  function addEntry() {
    onChange([...entries, { id: createId(), date: "", description: "" }]);
  }

  function removeEntry(id: string) {
    onChange(entries.filter((entry) => entry.id !== id));
  }

  function updateEntry(
    id: string,
    field: keyof Omit<TimelineEntry, "id">,
    text: string,
  ) {
    onChange(
      entries.map((entry) =>
        entry.id === id ? { ...entry, [field]: text } : entry,
      ),
    );
  }

  return (
    <div className="space-y-3">
      {entries.map((entry, i) => (
        <div key={entry.id} className="space-y-1.5 rounded-lg border border-border p-3">
          {/* Row 1: date + delete button
              On mobile these stack with the delete button next to the date.
              Full-width date input makes it easy to tap on small screens. */}
          <div className="flex items-center gap-2">
            {/* TODO: InstUI — TextInput does not support type="date"; using native input */}
            <input
              type="date"
              value={entry.date}
              onChange={(e) => updateEntry(entry.id, "date", e.target.value)}
              aria-label={`Timeline entry ${i + 1} date`}
              className="h-9 w-full rounded border border-border bg-background px-2 text-sm sm:w-auto"
            />
            <IconButton
              screenReaderLabel={`Remove timeline entry ${i + 1}`}
              withBackground={false}
              withBorder={false}
              onClick={() => removeEntry(entry.id)}
            >
              <Trash2 className="h-4 w-4 text-muted-foreground" />
            </IconButton>
          </div>
          {/* Row 2: description */}
          <TextInput
            renderLabel=""
            value={entry.description}
            onChange={(_, v) => updateEntry(entry.id, "description", v)}
            placeholder="What happens at this point?"
          />
        </div>
      ))}
      <Button color="secondary" size="small" onClick={addEntry} renderIcon={<Plus className="h-4 w-4" />}>
        Add timeline entry
      </Button>
    </div>
  );
}

function ChecklistEditor({
  value,
  onChange,
}: {
  value: ChecklistSectionValue;
  onChange: (v: unknown) => void;
}) {
  const items = React.useMemo(() => normalizeChecklistItems(value), [value]);

  React.useEffect(() => {
    if (needsChecklistNormalization(value)) {
      onChange(items);
    }
  }, [items, onChange, value]);

  function addItem() {
    const newItem: ChecklistItem = {
      id: createId(),
      text: "",
      checked: false,
    };
    onChange([...items, newItem]);
  }

  function removeItem(id: string) {
    onChange(items.filter((item) => item.id !== id));
  }

  function updateItem(id: string, updates: Partial<ChecklistItem>) {
    onChange(items.map((item) => (item.id === id ? { ...item, ...updates } : item)));
  }

  return (
    <div className="space-y-2">
      {items.map((item) => (
        <div
          key={item.id}
          className={cn(
            // Stack vertically on mobile, single row on sm+
            "flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:gap-2 sm:p-2",
            item.checked && "opacity-60",
          )}
        >
          {/* Row 1 (mobile): checkbox + text + delete */}
          <div className="flex flex-1 items-center gap-2">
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
            <IconButton
              screenReaderLabel={`Remove item "${item.text}"`}
              withBackground={false}
              withBorder={false}
              onClick={() => removeItem(item.id)}
            >
              <Trash2 className="h-4 w-4 text-muted-foreground" />
            </IconButton>
          </div>

          {/* Row 2 (mobile): deadline — full-width for easy tap */}
          {/* TODO: InstUI — TextInput does not support type="date"; using native input */}
          <input
            type="date"
            value={item.deadline ?? ""}
            onChange={(e) => updateItem(item.id, { deadline: e.target.value || undefined })}
            aria-label={`Deadline for "${item.text}"`}
            className="h-9 w-full rounded border border-border bg-background px-2 text-sm sm:w-auto sm:shrink-0"
          />
        </div>
      ))}
      <Button color="secondary" size="small" onClick={addItem} renderIcon={<Plus className="h-4 w-4" />}>
        Add item
      </Button>
    </div>
  );
}
