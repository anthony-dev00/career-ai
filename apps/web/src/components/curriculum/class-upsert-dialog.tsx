"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "react-hot-toast";
import { playSuccess } from "@/lib/sound";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { DatePicker } from "@/components/ui/date-picker";
import type { ClassWithDetails, TemplateDropdownItem } from "@/lib/curriculum/types";

interface ClassUpsertDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingClass?: ClassWithDetails | null;
  onSuccess: (cls: ClassWithDetails | null) => void;
}

// Grade options are now dynamic per template (from availableGrades)

export function ClassUpsertDialog({
  open,
  onOpenChange,
  editingClass,
  onSuccess,
}: ClassUpsertDialogProps) {
  const isEdit = !!editingClass;
  const nameRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // Template + grade state (create only)
  const [templates, setTemplates] = useState<TemplateDropdownItem[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [templatesFetchError, setTemplatesFetchError] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [selectedGrade, setSelectedGrade] = useState<string>("");

  // Schedule start (create only)
  const [startDate, setStartDate] = useState<Date | undefined>();
  const [startTime, setStartTime] = useState("08:00");

  // Sync form state when dialog opens or editingClass changes
  useEffect(() => {
    if (open) {
      setName(editingClass?.name ?? "");
      setDescription(editingClass?.description ?? "");
      setNameError(null);
      setSelectedTemplateId("");
      setSelectedGrade("");
      setStartDate(undefined);
      setStartTime("08:00");
    }
  }, [open, editingClass]);

  // Fetch subscribed templates when dialog opens in create mode
  useEffect(() => {
    if (open && !isEdit) {
      setTemplatesLoading(true);
      setTemplatesFetchError(false);
      fetch("/api/curriculum/manage/subscriptions")
        .then((res) => (res.ok ? res.json() : Promise.reject(res)))
        .then((body) => {
          const entries = (body.data ?? []) as Array<{
            templateId: string;
            templateName: string;
            modelType: string;
            totalWeeks: number;
            availableGrades: number[];
            isSubscribed: boolean;
          }>;
          setTemplates(
            entries
              .filter((e) => e.isSubscribed && e.availableGrades.length > 0)
              .map((e) => ({
                id: e.templateId,
                name: e.templateName,
                modelType: e.modelType,
                totalWeeks: e.totalWeeks,
                availableGrades: e.availableGrades,
              })),
          );
        })
        .catch(() => {
          setTemplatesFetchError(true);
        })
        .finally(() => setTemplatesLoading(false));
    }
  }, [open, isEdit]);

  // Auto-select grade when template has exactly one available grade
  useEffect(() => {
    if (selectedTemplateId) {
      const tmpl = templates.find((t) => t.id === selectedTemplateId);
      if (tmpl?.availableGrades.length === 1) {
        setSelectedGrade(String(tmpl.availableGrades[0]));
      }
    }
  }, [selectedTemplateId, templates]);

  // Auto-focus the name field when dialog opens
  useEffect(() => {
    if (open) {
      const id = setTimeout(() => nameRef.current?.focus(), 50);
      return () => clearTimeout(id);
    }
  }, [open]);

  // Derived: grades for the currently-selected template
  const selectedTemplateGrades: number[] = selectedTemplateId
    ? (templates.find((t) => t.id === selectedTemplateId)?.availableGrades ?? [])
    : [];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError("Name is required.");
      return;
    }
    if (!isEdit && selectedTemplateId && !selectedGrade) {
      toast.error("Please select a grade level.");
      return;
    }
    setNameError(null);
    setPending(true);

    try {
      const url = isEdit
        ? `/api/curriculum/classes/${editingClass!.id}`
        : "/api/curriculum/classes";
      const method = isEdit ? "PATCH" : "POST";

      const trimmedDescription = description.trim();
      const payload: Record<string, unknown> = {
        name: trimmedName,
        description: isEdit
          ? trimmedDescription || null
          : trimmedDescription || undefined,
      };

      // Add template + grade for create mode
      if (!isEdit && selectedTemplateId) {
        payload.templateId = selectedTemplateId;
        payload.grade = Number(selectedGrade);
      }

      // Add scheduled start date/time
      if (!isEdit && startDate && /^\d{1,2}:\d{2}$/.test(startTime)) {
        const [hours, minutes] = startTime.split(":").map(Number);
        const dt = new Date(startDate);
        dt.setHours(hours, minutes, 0, 0);
        if (!Number.isNaN(dt.getTime())) {
          payload.startsAt = dt.toISOString();
        }
      }

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        const message = (body as { error?: string })?.error ?? "Something went wrong.";
        toast.error(message);
        return;
      }

      const body = await res.json();

      if (isEdit) {
        const updated: ClassWithDetails = body.data ?? body;
        playSuccess();
        toast.success("Class updated.");
        onSuccess(updated);
      } else {
        playSuccess();
        toast.success(selectedTemplateId ? "Class created with curriculum." : "Class created.");
        onSuccess(null);
      }

      onOpenChange(false);
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!pending || next) onOpenChange(next); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit class" : "Create class"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update the class name and description."
              : "Add a new class to organize your students and curriculum."}
          </DialogDescription>
        </DialogHeader>

        <form id="class-upsert-form" onSubmit={handleSubmit} noValidate>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="class-name">
                Name <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id="class-name"
                ref={nameRef}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Period 3 – Career Readiness"
                maxLength={200}
                aria-invalid={!!nameError}
                disabled={pending}
              />
              {nameError ? <FieldError errors={[nameError]} /> : null}
            </Field>

            <Field>
              <FieldLabel htmlFor="class-description">Description</FieldLabel>
              <Textarea
                id="class-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional – a short note about this class"
                maxLength={1000}
                rows={3}
                disabled={pending}
              />
            </Field>

            {/* Template + Grade pickers (create mode only) */}
            {!isEdit ? (
              <>
                <Field>
                  <FieldLabel htmlFor="class-template">Curriculum Template</FieldLabel>
                  {templatesLoading ? (
                    <div className="h-9 animate-pulse rounded-md bg-muted" />
                  ) : templatesFetchError ? (
                    <p className="text-xs text-destructive">
                      Failed to load templates. Please close and try again.
                    </p>
                  ) : templates.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No subscribed templates available. Ask your org admin to subscribe to a curriculum.
                    </p>
                  ) : (
                    <Select
                      value={selectedTemplateId || "__none__"}
                      onValueChange={(v) => {
                        setSelectedTemplateId(v === "__none__" ? "" : v);
                        setSelectedGrade("");
                      }}
                      disabled={pending}
                    >
                      <SelectTrigger id="class-template">
                        <SelectValue placeholder="None — create without curriculum" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">None — create without curriculum</SelectItem>
                        {templates.map((t) => (
                          <SelectItem key={t.id} value={t.id}>
                            {t.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>

                {selectedTemplateId && selectedTemplateGrades.length === 0 && (
                  <p className="text-xs text-amber-600">
                    This template has no lesson content yet.
                  </p>
                )}

                {selectedTemplateId && selectedTemplateGrades.length > 0 && (
                  <Field>
                    <FieldLabel htmlFor="class-grade">
                      Grade Level <span className="text-destructive">*</span>
                    </FieldLabel>
                    <Select
                      value={selectedGrade}
                      onValueChange={setSelectedGrade}
                      disabled={pending}
                    >
                      <SelectTrigger id="class-grade">
                        <SelectValue placeholder="Select a grade" />
                      </SelectTrigger>
                      <SelectContent>
                        {selectedTemplateGrades.map((g) => (
                          <SelectItem key={g} value={String(g)}>
                            Grade {g}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                )}

                {/* Schedule start date/time */}
                <Field>
                  <FieldLabel>Schedule Start (optional)</FieldLabel>
                  <p className="text-xs text-muted-foreground mb-2">
                    Set when the class begins. You can also start it manually later.
                  </p>
                  <div className="flex gap-2">
                    <div className="flex-1">
                      <DatePicker
                        value={startDate}
                        onChange={setStartDate}
                        placeholder="Pick start date"
                      />
                    </div>
                    <Input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-28"
                      disabled={pending || !startDate}
                    />
                  </div>
                </Field>
              </>
            ) : null}
          </FieldGroup>
        </form>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            sound="swoosh"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            Cancel
          </Button>
          <Button type="submit" form="class-upsert-form" disabled={pending}>
            {pending
              ? isEdit ? "Saving..." : "Creating..."
              : isEdit ? "Save" : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
