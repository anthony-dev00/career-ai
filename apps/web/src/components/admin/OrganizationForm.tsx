"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";

import {
  invalidateQueryKeys,
  organizationMutationInvalidationKeys,
} from "@/lib/admin/api/invalidation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { COMMON_TIMEZONES } from "@/lib/curriculum/constants";

type OrganizationFormProps = {
  mode?: "create" | "edit";
  organization?: {
    id: string;
    name: string;
    tokensMonthly: number;
    tokenStartDate: string;
    tokenEndDate: string | null;
    billingModel?: string;
    poolCreditsTotal?: number;
    overdraftPolicy?: string;
    timezone?: string;
  };
  className?: string;
};


export const organizationFormSchema = z
  .object({
    name: z.string().min(1, "Organization name is required."),
    tokensMonthly: z.coerce.number().int().min(0, "Monthly tokens cannot be negative."),
    tokenStartDate: z.date({ required_error: "Start date is required." }),
    tokenEndDate: z.date().nullable(),
    billingModel: z.enum(["INDIVIDUAL", "POOLED"]),
    poolCreditsTotal: z.coerce.number().int().nonnegative(),
    overdraftPolicy: z.enum(["SOFT", "HARD"]),
    timezone: z.string().min(1, "Timezone is required."),
  })
  .superRefine((data, ctx) => {
    if (data.billingModel === "POOLED" && !data.tokenEndDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "End date is required for pooled billing.",
        path: ["tokenEndDate"],
      });
    }
  });

export function OrganizationForm({ mode = "create", organization, className }: OrganizationFormProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [requestError, setRequestError] = useState<string | null>(null);

  const defaultValues = useMemo(
    () => ({
      name: organization?.name ?? "",
      tokensMonthly: organization?.tokensMonthly ?? 0,
      tokenStartDate: organization?.tokenStartDate
        ? new Date(organization.tokenStartDate)
        : new Date(),
      tokenEndDate: organization?.tokenEndDate
        ? new Date(organization.tokenEndDate)
        : null,
      billingModel: (organization?.billingModel ?? "POOLED") as "INDIVIDUAL" | "POOLED",
      poolCreditsTotal: organization?.poolCreditsTotal ?? 0,
      overdraftPolicy: (organization?.overdraftPolicy ?? "SOFT") as "SOFT" | "HARD",
      timezone: organization?.timezone ?? "UTC",
    }),
    [organization],
  );

  const form = useForm({
    defaultValues,
    validators: {
      onChange: organizationFormSchema,
    },
    onSubmit: async ({ value }) => {
      setRequestError(null);

      const payload = {
        name: value.name,
        tokensMonthly: Number(value.tokensMonthly),
        tokenStartDate: value.tokenStartDate.toISOString(),
        tokenEndDate: value.tokenEndDate ? value.tokenEndDate.toISOString() : null,
        billingModel: value.billingModel,
        timezone: value.timezone,
        ...(value.billingModel === "POOLED"
          ? {
              poolCreditsTotal: Number(value.poolCreditsTotal ?? 0),
              overdraftPolicy: value.overdraftPolicy,
            }
          : {}),
      };

      const url =
        mode === "edit" && organization
          ? `/api/admin/organizations/${organization.id}`
          : "/api/admin/organizations";
      const method = mode === "edit" ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        const message = body?.error ?? "Unable to save organization.";
        setRequestError(message);
        toast.error(message);
        return;
      }

      const body = await response.json().catch(() => ({}));
      const orgId: string | undefined = body?.organization?.id ?? organization?.id;
      toast.success(mode === "edit" ? "Organization updated." : "Organization created.");

      await invalidateQueryKeys(queryClient, organizationMutationInvalidationKeys(orgId));

      if (mode === "create" && orgId) {
        router.push(`/admin/organizations/${orgId}`);
        router.refresh();
        return;
      }

      router.refresh();
    },
  });

  return (
    <Card className={cn("shadow-sm", className)}>
      <CardHeader>
        <CardTitle>{mode === "edit" ? "Edit organization" : "New organization"}</CardTitle>
        <CardDescription>
          Configure token budget, billing model, and active date range for this organization.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
          noValidate
        >
          <FieldGroup>
            <form.Field name="name">
              {(field) => {
                const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor="organization-name">Organization name</FieldLabel>
                    <Input
                      id="organization-name"
                      name={field.name}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.target.value)}
                      aria-invalid={isInvalid}
                      placeholder="Acme Academy"
                    />
                    <FieldDescription>
                      The name shown across admin and learner views.
                    </FieldDescription>
                    {isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
                  </Field>
                );
              }}
            </form.Field>

            <form.Field name="tokenStartDate">
              {(field) => {
                const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor="organization-start-date">Start date</FieldLabel>
                    <DatePicker
                      value={field.state.value}
                      onChange={(value) => field.handleChange(value ?? new Date())}
                    />
                    <FieldDescription>
                      First day tokens become active for this organization.
                    </FieldDescription>
                    {isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
                  </Field>
                );
              }}
            </form.Field>

            <form.Subscribe selector={(state) => state.values.billingModel}>
              {(billingModel) => (
                <form.Field name="tokenEndDate">
                  {(field) => {
                    const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
                    const isPooled = billingModel === "POOLED";
                    return (
                      <Field data-invalid={isInvalid}>
                        <FieldLabel htmlFor="organization-end-date">
                          End date{isPooled ? " *" : " (optional)"}
                        </FieldLabel>
                        <DatePicker
                          value={field.state.value ?? undefined}
                          onChange={(value) => field.handleChange(value ?? null)}
                          placeholder="No end date"
                        />
                        <FieldDescription>
                          {isPooled
                            ? "Required for pooled billing. Defines the contract term end."
                            : "Leave blank to keep access open-ended."}
                        </FieldDescription>
                        {isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
                      </Field>
                    );
                  }}
                </form.Field>
              )}
            </form.Subscribe>

            {/* Billing Model */}
            <form.Field name="billingModel">
              {(field) => (
                <Field>
                  <FieldLabel>Billing model</FieldLabel>
                  <form.Subscribe selector={(state) => state.values.billingModel}>
                    {(billingModel) => (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          className={cn(
                            "flex-1 rounded-lg border px-4 py-2 text-sm font-medium transition-colors",
                            billingModel === "POOLED"
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-border bg-white text-muted-foreground hover:bg-secondary/30",
                          )}
                          onClick={() => field.handleChange("POOLED")}
                        >
                          Pooled
                        </button>
                        <button
                          type="button"
                          className={cn(
                            "flex-1 rounded-lg border px-4 py-2 text-sm font-medium transition-colors",
                            billingModel === "INDIVIDUAL"
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-border bg-white text-muted-foreground hover:bg-secondary/30",
                          )}
                          onClick={() => field.handleChange("INDIVIDUAL")}
                        >
                          Individual
                        </button>
                      </div>
                    )}
                  </form.Subscribe>
                  <FieldDescription>
                    Pooled shares a single credit budget across all members. Individual gives each member their own wallet.
                  </FieldDescription>
                </Field>
              )}
            </form.Field>

            {/* Billing-model-specific credit fields */}
            <form.Subscribe selector={(state) => state.values.billingModel}>
              {(billingModel) =>
                billingModel === "POOLED" ? (
                  <>
                    <form.Field name="poolCreditsTotal">
                      {(field) => {
                        const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
                        return (
                          <Field data-invalid={isInvalid}>
                            <FieldLabel htmlFor="organization-pool-credits">
                              Total contract budget
                            </FieldLabel>
                            <Input
                              id="organization-pool-credits"
                              type="number"
                              min={0}
                              name={field.name}
                              value={field.state.value ?? 0}
                              onBlur={field.handleBlur}
                              onChange={(event) =>
                                field.handleChange(Number(event.target.value || 0))
                              }
                              aria-invalid={isInvalid}
                            />
                            <FieldDescription>
                              Total credits for the entire contract term, shared across all organization members.
                            </FieldDescription>
                            {isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
                          </Field>
                        );
                      }}
                    </form.Field>

                    <form.Field name="overdraftPolicy">
                      {(field) => (
                        <Field>
                          <FieldLabel htmlFor="organization-overdraft-policy">
                            Overdraft policy
                          </FieldLabel>
                          <Select
                            value={field.state.value}
                            onValueChange={(val) =>
                              field.handleChange(val as "SOFT" | "HARD")
                            }
                          >
                            <SelectTrigger
                              id="organization-overdraft-policy"
                              className="w-full"
                            >
                              <SelectValue placeholder="Select policy" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="SOFT">Soft Allow</SelectItem>
                              <SelectItem value="HARD">Hard Block</SelectItem>
                            </SelectContent>
                          </Select>
                          <FieldDescription>
                            Hard block prevents new sessions when the pool is exhausted.
                          </FieldDescription>
                        </Field>
                      )}
                    </form.Field>

                    <form.Field name="timezone">
                      {(field) => (
                        <Field>
                          <FieldLabel htmlFor="organization-timezone">
                            Timezone
                          </FieldLabel>
                          <Select
                            value={field.state.value}
                            onValueChange={(val) => field.handleChange(val)}
                          >
                            <SelectTrigger
                              id="organization-timezone"
                              className="w-full"
                            >
                              <SelectValue placeholder="Select timezone" />
                            </SelectTrigger>
                            <SelectContent>
                              {COMMON_TIMEZONES.map((tz) => (
                                <SelectItem key={tz} value={tz}>
                                  {tz.replace(/_/g, " ")}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FieldDescription>
                            Timezone used for contract date boundaries and usage reporting.
                          </FieldDescription>
                        </Field>
                      )}
                    </form.Field>
                  </>
                ) : (
                  <form.Field name="tokensMonthly">
                    {(field) => {
                      const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
                      return (
                        <Field data-invalid={isInvalid}>
                          <FieldLabel htmlFor="organization-tokens">Monthly tokens (per user)</FieldLabel>
                          <Input
                            id="organization-tokens"
                            type="number"
                            min={0}
                            name={field.name}
                            value={field.state.value}
                            onBlur={field.handleBlur}
                            onChange={(event) => field.handleChange(Number(event.target.value || 0))}
                            aria-invalid={isInvalid}
                          />
                          <FieldDescription>
                            Per-user token budget allocated to each member&apos;s individual wallet.
                          </FieldDescription>
                          {isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
                        </Field>
                      );
                    }}
                  </form.Field>
                )
              }
            </form.Subscribe>
          </FieldGroup>

          {requestError ? <p className="text-sm text-destructive">{requestError}</p> : null}

          <form.Subscribe selector={(state) => [state.isSubmitting]}>
            {([isSubmitting]) => (
              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting
                  ? "Saving..."
                  : mode === "edit"
                    ? "Save changes"
                    : "Create organization"}
              </Button>
            )}
          </form.Subscribe>
        </form>
      </CardContent>
    </Card>
  );
}
