"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { Copy, Check } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";

import {
  invalidateQueryKeys,
  inviteMutationInvalidationKeys,
} from "@/lib/admin/api/invalidation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";

/**
 * Workspace-admin form for inviting an ORG_ADMIN to a target organization.
 *
 * FERPA boundary: this form is the ONLY user-creation surface available to
 * Thorne workspace staff, and it is restricted to the `ORG_ADMIN` role.
 * Inviting STUDENT / TEACHER members is org-admin scope and lives at
 * `/api/organization/invites` (requireOrgAdmin). The org-admin invited here
 * is the customer's own administrator who then manages their tenant's
 * end-users — Thorne never invites end-users directly.
 *
 * Multiple ORG_ADMINs per organization are allowed: re-submit the form with
 * a different email to invite additional admins.
 *
 * Posts to `POST /api/admin/invites` with `role` forced server-side to
 * `ORG_ADMIN` (the form does not even render a role picker — the contract
 * is enforced both client- and server-side).
 */
export const orgAdminInviteFormSchema = z.object({
  name: z.string().min(1, "Name is required."),
  email: z.string().email("Enter a valid email."),
});

export function UserInviteForm({
  organizationId,
  organizationName,
  embedded = false,
}: {
  organizationId: string;
  organizationName: string;
  embedded?: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [requestError, setRequestError] = useState<string | null>(null);
  const [lastInvite, setLastInvite] = useState<{
    email: string;
    redeemUrl: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const handleCopyLink = useCallback(async () => {
    if (!lastInvite) return;
    try {
      await navigator.clipboard.writeText(lastInvite.redeemUrl);
      setCopied(true);
      toast.success("Invite link copied to clipboard.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Failed to copy — check browser permissions.");
    }
  }, [lastInvite]);

  const form = useForm({
    defaultValues: {
      name: "",
      email: "",
    },
    validators: {
      onSubmit: orgAdminInviteFormSchema,
      onBlur: orgAdminInviteFormSchema,
    },
    onSubmit: async ({ value, formApi }) => {
      setRequestError(null);

      const response = await fetch("/api/admin/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...value,
          organizationId,
          // Role is hardcoded — server re-asserts this regardless of body.
          // Defense-in-depth on the FERPA boundary.
          role: "ORG_ADMIN",
        }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
        invite?: { email?: string; redeemUrl?: string };
      };

      if (!response.ok) {
        const message = body?.error ?? "Unable to send invite.";
        setRequestError(message);
        setLastInvite(null);
        toast.error(message);
        return;
      }

      const redeemUrl = body?.invite?.redeemUrl;
      if (redeemUrl) {
        setLastInvite({ email: value.email, redeemUrl });
      }

      toast.success(`Org admin invite sent to ${value.email}.`);
      formApi.reset();
      await invalidateQueryKeys(
        queryClient,
        inviteMutationInvalidationKeys(organizationId),
      );
      router.refresh();
    },
  });

  const body = (
    <>
      {!embedded ? (
        <p className="mb-4 text-sm text-muted-foreground">
          Invite an admin to manage <strong>{organizationName}</strong>. They
          receive an email with a redemption link and become an ORG_ADMIN on
          accept. Multiple admins per org are allowed — submit again to invite
          another.
        </p>
      ) : (
        <p className="mb-4 text-sm text-muted-foreground">
          Send a single ORG_ADMIN invite to <strong>{organizationName}</strong>.
          The invitee receives an email with a redemption link.
        </p>
      )}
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
                const isInvalid =
                  field.state.meta.isTouched && !field.state.meta.isValid;
                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor="invite-name">Full name</FieldLabel>
                    <Input
                      id="invite-name"
                      name={field.name}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                      aria-invalid={isInvalid}
                      placeholder="Jane Doe"
                    />
                    {isInvalid ? (
                      <FieldError errors={field.state.meta.errors} />
                    ) : null}
                  </Field>
                );
              }}
            </form.Field>
            <form.Field name="email">
              {(field) => {
                const isInvalid =
                  field.state.meta.isTouched && !field.state.meta.isValid;
                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor="invite-email">Email</FieldLabel>
                    <Input
                      id="invite-email"
                      name={field.name}
                      type="email"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                      aria-invalid={isInvalid}
                      placeholder="admin@school.example"
                    />
                    {isInvalid ? (
                      <FieldError errors={field.state.meta.errors} />
                    ) : null}
                  </Field>
                );
              }}
            </form.Field>
          </FieldGroup>
          {requestError ? (
            <p className="text-sm text-destructive" role="alert">
              {requestError}
            </p>
          ) : null}
          <form.Subscribe
            selector={(state) => [state.canSubmit, state.isSubmitting]}
          >
            {([canSubmit, isSubmitting]) => (
              <Button type="submit" disabled={!canSubmit}>
                {isSubmitting ? "Sending..." : "Send invite"}
              </Button>
            )}
          </form.Subscribe>
        </form>
        {lastInvite ? (
          <div className="mt-4 rounded-md border border-dashed border-primary/40 bg-primary/5 p-3">
            <p className="mb-1 text-sm font-medium">
              Invite link for {lastInvite.email}
            </p>
            <p className="mb-2 text-xs text-muted-foreground">
              An email was sent. You can also share this link directly.
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 truncate rounded bg-muted px-2 py-1 text-xs">
                {lastInvite.redeemUrl}
              </code>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={handleCopyLink}
              >
                {copied ? (
                  <Check className="mr-1 size-3.5" />
                ) : (
                  <Copy className="mr-1 size-3.5" />
                )}
                {copied ? "Copied" : "Copy link"}
              </Button>
            </div>
          </div>
        ) : null}
    </>
  );

  if (embedded) {
    return body;
  }

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle>Invite organization admin</CardTitle>
        <CardDescription>
          Workspace admins can invite organization admins only. Students and
          teachers are invited by the org&apos;s own admins from inside the
          organization portal.
        </CardDescription>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}
