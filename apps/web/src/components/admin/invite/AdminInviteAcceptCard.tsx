"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "@tanstack/react-form";
import { toast } from "sonner";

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

import { ADMIN_INVITE_ACCEPT_ENDPOINT } from "./constants";
import { acceptInviteFormSchema } from "./schemas";
import type { AdminInviteAcceptCardProps } from "./types";

export function AdminInviteAcceptCard({
  token,
  email,
  name,
  expired,
  revoked,
  redeemed,
}: AdminInviteAcceptCardProps) {
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const form = useForm({
    defaultValues: { password: "", confirm: "" },
    validators: {
      onSubmit: acceptInviteFormSchema,
      onBlur: acceptInviteFormSchema,
    },
    onSubmit: async ({ value }) => {
      setError(null);

      if (value.password !== value.confirm) {
        setError("Passwords do not match.");
        return;
      }

      let res: Response;
      try {
        res = await fetch(ADMIN_INVITE_ACCEPT_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token, password: value.password }),
        });
      } catch {
        const message = "Network error. Please try again.";
        setError(message);
        toast.error(message);
        return;
      }

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        const message = body?.error ?? "Failed to accept invite.";
        setError(message);
        toast.error(message);
        return;
      }

      toast.success("Account created. Redirecting…");
      router.replace("/admin/dashboard");
    },
  });

  if (revoked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-muted/30 px-4">
        <Card className="w-full max-w-md shadow-lg">
          <CardHeader>
            <CardTitle>Invitation revoked</CardTitle>
            <CardDescription>
              This invitation is no longer valid.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              This invitation has been revoked. Please contact your admin if you
              believe this is a mistake.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (redeemed) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-muted/30 px-4">
        <Card className="w-full max-w-md shadow-lg">
          <CardHeader>
            <CardTitle>Invitation already used</CardTitle>
            <CardDescription>
              This invitation has already been redeemed.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              An account was already created with this invite. Please{" "}
              <Link href="/admin/login" className="underline">
                sign in
              </Link>{" "}
              instead.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (expired) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-muted/30 px-4">
        <Card className="w-full max-w-md shadow-lg">
          <CardHeader>
            <CardTitle>Invitation expired</CardTitle>
            <CardDescription>This invitation link has expired.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Please ask an admin to send you a new invitation.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/30 px-4">
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader>
          <CardTitle>Accept admin invite</CardTitle>
          <CardDescription>
            Set a password to create your admin account.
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
              <Field>
                <FieldLabel htmlFor="invite-name">Name</FieldLabel>
                <Input
                  id="invite-name"
                  value={name}
                  readOnly
                  disabled
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="invite-email">Email</FieldLabel>
                <Input
                  id="invite-email"
                  type="email"
                  value={email}
                  readOnly
                  disabled
                />
              </Field>

              <form.Field name="password">
                {(field) => {
                  const isInvalid =
                    field.state.meta.isTouched && !field.state.meta.isValid;
                  return (
                    <Field data-invalid={isInvalid}>
                      <FieldLabel htmlFor="invite-password">Password</FieldLabel>
                      <Input
                        id="invite-password"
                        type="password"
                        name={field.name}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(e) => field.handleChange(e.target.value)}
                        aria-invalid={isInvalid}
                        placeholder="At least 8 characters"
                      />
                      {isInvalid ? (
                        <FieldError errors={field.state.meta.errors} />
                      ) : null}
                    </Field>
                  );
                }}
              </form.Field>

              <form.Field
                name="confirm"
                validators={{
                  onChangeListenTo: ["password"],
                  onChange: ({ value, fieldApi }) => {
                    if (
                      value &&
                      value !== fieldApi.form.getFieldValue("password")
                    ) {
                      return "Passwords do not match.";
                    }
                    return undefined;
                  },
                }}
              >
                {(field) => {
                  const isInvalid =
                    field.state.meta.isTouched && !field.state.meta.isValid;
                  return (
                    <Field data-invalid={isInvalid}>
                      <FieldLabel htmlFor="invite-confirm">
                        Confirm password
                      </FieldLabel>
                      <Input
                        id="invite-confirm"
                        type="password"
                        name={field.name}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(e) => field.handleChange(e.target.value)}
                        aria-invalid={isInvalid}
                      />
                      {isInvalid ? (
                        <FieldError errors={field.state.meta.errors} />
                      ) : null}
                    </Field>
                  );
                }}
              </form.Field>
            </FieldGroup>

            {error ? <p className="text-sm text-destructive">{error}</p> : null}

            <form.Subscribe selector={(state) => [state.isSubmitting]}>
              {([isSubmitting]) => (
                <Button
                  type="submit"
                  className="w-full"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? "Creating account…" : "Create account"}
                </Button>
              )}
            </form.Subscribe>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
