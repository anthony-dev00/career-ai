"use client";

import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";

import {
  invalidateQueryKeys,
  poolMutationInvalidationKeys,
} from "@/lib/admin/api/invalidation";
import { adminQueryKeys } from "@/lib/admin/api/query-keys";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

type PoolData = {
  pool: {
    creditsTotal: number;
    overdraftPolicy: "SOFT" | "HARD";
    contractStart: string | null;
    contractEnd: string | null;
  } | null;
};

const settingsSchema = z.object({
  poolCreditsTotal: z.coerce
    .number()
    .int()
    .nonnegative("Contract budget cannot be negative."),
  overdraftPolicy: z.enum(["SOFT", "HARD"]),
});

interface PoolSettingsTabProps {
  orgId: string;
}

type ResolvedPool = {
  creditsTotal: number;
  overdraftPolicy: "SOFT" | "HARD";
  contractStart: string | null;
  contractEnd: string | null;
};

function PoolSettingsForm({
  orgId,
  pool,
}: {
  orgId: string;
  pool: ResolvedPool;
}) {
  const queryClient = useQueryClient();
  const [requestError, setRequestError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async (payload: {
      poolCreditsTotal: number;
      overdraftPolicy: "SOFT" | "HARD";
    }) => {
      const res = await fetch(`/api/admin/organizations/${orgId}/pool`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { error?: string })?.error ?? "Failed to save settings.");
      }
    },
    onSuccess: () => {
      void invalidateQueryKeys(queryClient, poolMutationInvalidationKeys(orgId));
      toast.success("Pool settings saved.");
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message : "Failed to save settings.";
      setRequestError(message);
      toast.error(message);
    },
  });

  const form = useForm({
    defaultValues: {
      poolCreditsTotal: pool.creditsTotal,
      overdraftPolicy: pool.overdraftPolicy,
    },
    validators: {
      onSubmit: settingsSchema,
      onBlur: settingsSchema,
    },
    onSubmit: async ({ value }) => {
      setRequestError(null);
      mutation.mutate({
        poolCreditsTotal: Number(value.poolCreditsTotal),
        overdraftPolicy: value.overdraftPolicy,
      });
    },
  });

  return (
    <Card className="rounded-xl border border-border bg-white shadow-sm">
      <CardHeader>
        <CardTitle>Pool configuration</CardTitle>
        <CardDescription>
          Adjust the contract budget and overdraft behaviour for this organization.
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
            <form.Field name="poolCreditsTotal">
              {(field) => {
                const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor="pool-credits-total">
                      Total contract budget (credits)
                    </FieldLabel>
                    <Input
                      id="pool-credits-total"
                      type="number"
                      min={0}
                      name={field.name}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(Number(e.target.value || 0))}
                      aria-invalid={isInvalid}
                    />
                    <FieldDescription>
                      Total credits available for the entire contract term.
                    </FieldDescription>
                    {isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
                  </Field>
                );
              }}
            </form.Field>

            <form.Field name="overdraftPolicy">
              {(field) => {
                const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor="overdraft-policy">Overdraft policy</FieldLabel>
                    <Select
                      value={field.state.value}
                      onValueChange={(value) =>
                        field.handleChange(value as "SOFT" | "HARD")
                      }
                    >
                      <SelectTrigger id="overdraft-policy" className="w-full">
                        <SelectValue placeholder="Select policy" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="SOFT">Soft Allow</SelectItem>
                        <SelectItem value="HARD">Hard Block</SelectItem>
                      </SelectContent>
                    </Select>
                    <FieldDescription>
                      Soft Allow: members can continue over the limit. Hard Block: usage is
                      blocked once the pool is exhausted.
                    </FieldDescription>
                    {isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
                  </Field>
                );
              }}
            </form.Field>

          </FieldGroup>

          {/* Contract dates (read-only — managed via Renew) */}
          {pool.contractStart && pool.contractEnd && (
            <div className="rounded-lg border border-border bg-secondary/30 p-3">
              <p className="text-xs font-medium text-muted-foreground">Contract Period</p>
              <p className="mt-1 text-sm text-foreground">
                {new Date(pool.contractStart).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
                {" \u2192 "}
                {new Date(pool.contractEnd).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                To change contract dates, use Renew Contract below.
              </p>
            </div>
          )}

          {requestError ? (
            <p className="text-sm text-destructive">{requestError}</p>
          ) : null}

          <form.Subscribe selector={(state) => [state.isSubmitting]}>
            {([isSubmitting]) => (
              <Button
                type="submit"
                disabled={isSubmitting || mutation.isPending}
              >
                {isSubmitting || mutation.isPending ? "Saving..." : "Save changes"}
              </Button>
            )}
          </form.Subscribe>
        </form>
      </CardContent>
    </Card>
  );
}

function RenewContractDialog({
  orgId,
  open,
  onOpenChange,
}: {
  orgId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [creditsTotal, setCreditsTotal] = useState("");
  const [startDate, setStartDate] = useState<Date | undefined>(undefined);
  const [endDate, setEndDate] = useState<Date | undefined>(undefined);

  const mutation = useMutation({
    mutationFn: async () => {
      const credits = parseInt(creditsTotal, 10);
      if (!Number.isFinite(credits) || credits <= 0) throw new Error("Credits must be positive.");
      if (!startDate || !endDate) throw new Error("Both dates are required.");
      if (endDate <= startDate) throw new Error("End date must be after start date.");

      const res = await fetch(`/api/admin/organizations/${orgId}/pool/renew`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          creditsTotal: credits,
          tokenStartDate: startDate.toISOString(),
          tokenEndDate: endDate.toISOString(),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { error?: string })?.error ?? "Failed to renew contract.");
      }
    },
    onSuccess: () => {
      void invalidateQueryKeys(queryClient, poolMutationInvalidationKeys(orgId));
      toast.success("Contract renewed successfully.");
      onOpenChange(false);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to renew.");
    },
  });

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Renew Contract</AlertDialogTitle>
          <AlertDialogDescription>
            This resets the credit pool to zero and starts a new contract period.
            The previous contract state will be preserved in the audit log.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="renew-credits">New credit budget</Label>
            <Input
              id="renew-credits"
              type="number"
              min={1}
              value={creditsTotal}
              onChange={(e) => setCreditsTotal(e.target.value)}
              placeholder="e.g. 1000"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Start date</Label>
              <DatePicker
                value={startDate}
                onChange={(date) => setStartDate(date ?? undefined)}
                placeholder="Select start"
              />
            </div>
            <div className="space-y-1.5">
              <Label>End date</Label>
              <DatePicker
                value={endDate}
                onChange={(date) => setEndDate(date ?? undefined)}
                placeholder="Select end"
              />
            </div>
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
            <p className="text-xs text-amber-800">
              Warning: This will reset all consumed credits and bonus credits to zero.
              All active alerts will be resolved.
            </p>
          </div>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={mutation.isPending}>Cancel</AlertDialogCancel>
          <Button onClick={() => mutation.mutate()} disabled={mutation.isPending} variant="destructive">
            {mutation.isPending ? "Renewing..." : "Renew Contract"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function PoolSettingsTab({ orgId }: PoolSettingsTabProps) {
  const [renewOpen, setRenewOpen] = useState(false);

  const poolQuery = useQuery<PoolData>({
    queryKey: adminQueryKeys.organizations.pool.summary(orgId),
    queryFn: async () => {
      const res = await fetch(`/api/admin/organizations/${orgId}/pool`);
      if (!res.ok) throw new Error("Failed to load pool status.");
      return res.json() as Promise<PoolData>;
    },
    staleTime: 30_000,
  });

  if (poolQuery.isPending) {
    return (
      <div className="space-y-4 pt-4">
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    );
  }

  if (poolQuery.isError || !poolQuery.data?.pool) {
    return (
      <p className="pt-4 text-sm text-muted-foreground">
        {poolQuery.isError
          ? "Unable to load pool settings."
          : "No credit pool configured for this organization."}
      </p>
    );
  }

  return (
    <div className="space-y-6 pt-4">
      <PoolSettingsForm
        orgId={orgId}
        pool={poolQuery.data.pool}
      />
      <div className="flex items-center gap-3">
        <Button variant="outline" sound="swoosh" onClick={() => setRenewOpen(true)}>
          Renew Contract
        </Button>
        <p className="text-xs text-muted-foreground">
          Start a new contract period with fresh credits.
        </p>
      </div>
      <RenewContractDialog
        orgId={orgId}
        open={renewOpen}
        onOpenChange={setRenewOpen}
      />
    </div>
  );
}
