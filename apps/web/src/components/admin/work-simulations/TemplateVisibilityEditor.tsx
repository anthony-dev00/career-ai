"use client";

import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { FieldDescription, FieldLabel } from "@/components/ui/field";
import { MultiSelectDropdown } from "@/components/admin/work-simulations/MultiSelectDropdown";

type Organization = { id: string; name: string };

const templateVisibilitySchema = z
  .object({
    organizationIds: z.array(z.string()),
  })
  .superRefine((value, ctx) => {
    if (value.organizationIds.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Select at least one organization.",
        path: ["organizationIds"],
      });
    }
  });

export function TemplateVisibilityEditor({
  templateId,
  organizations,
  initialOrganizationIds,
}: {
  templateId: string;
  organizations: Organization[];
  initialOrganizationIds: string[];
}) {
  const [organizationIds, setOrganizationIds] = useState<string[]>(
    initialOrganizationIds.length > 0
      ? initialOrganizationIds
      : organizations.map((organization) => organization.id),
  );
  const [isSaving, setIsSaving] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const hasError = Boolean(requestError);

  const organizationOptions = organizations.map((organization) => ({
    value: organization.id,
    label: organization.name,
  }));

  const handleSave = async () => {
    const parsed = templateVisibilitySchema.safeParse({ organizationIds });
    if (!parsed.success) {
      const message =
        parsed.error.issues[0]?.message ?? "Please review visibility settings.";
      setRequestError(message);
      toast.error(message);
      return;
    }

    try {
      setIsSaving(true);
      setRequestError(null);
      const allSelected = organizationIds.length === organizations.length;
      const response = await fetch(
        `/api/admin/work-simulations/templates/${templateId}/visibility`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            visibilityMode: allSelected ? "ALL_ORGS" : "SELECTED_ORGS",
            organizationIds: allSelected ? undefined : organizationIds,
          }),
        },
      );

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(payload?.error ?? "Failed to update visibility.");
      }
      toast.success("Visibility updated.");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to update visibility.";
      setRequestError(message);
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
        <div
          className="space-y-2"
          data-invalid={hasError || undefined}
          aria-invalid={hasError || undefined}
        >
          <FieldLabel>Organizations</FieldLabel>
          <MultiSelectDropdown
            label="Organizations"
            options={organizationOptions}
            selectedValues={organizationIds}
            onChange={setOrganizationIds}
            placeholder="Select organizations"
          />
          <FieldDescription>
            All selected = all organizations access. Partial selection = selected organizations only.
          </FieldDescription>
        </div>
        <Button type="button" onClick={handleSave} disabled={isSaving}>
          {isSaving ? "Saving..." : "Save"}
        </Button>
      </div>
      {requestError ? <p className="text-xs text-destructive">{requestError}</p> : null}
    </div>
  );
}
