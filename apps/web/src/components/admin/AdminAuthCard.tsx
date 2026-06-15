"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "@tanstack/react-form";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

export const adminAuthSchema = z.object({
  name: z.string(),
  email: z.string().email(),
  password: z.string().min(8),
});

type Mode = "login" | "signup";

export function AdminAuthCard({ mode }: { mode: Mode }) {
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const title = mode === "signup" ? "Create admin" : "Admin login";
  const description =
    mode === "signup"
      ? "Create the first admin account to manage organizations and users."
      : "Sign in to the admin console.";
  const formSchema =
      mode === "signup"
      ? adminAuthSchema.extend({ name: z.string().min(1, "Name is required.") })
      : adminAuthSchema;

  const form = useForm({
    defaultValues: {
      name: "",
      email: "",
      password: "",
    },
    validators: {
      onSubmit: formSchema,
      onBlur: formSchema,
    },
    onSubmit: async ({ value }) => {
      setError(null);

      const endpoint = mode === "signup" ? "/api/admin/signup" : "/api/admin/login";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: mode === "signup" ? value.name : undefined,
          email: value.email,
          password: value.password,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        const message = body?.error ?? "Unable to authenticate";
        setError(message);
        toast.error(message);
        return;
      }

      toast.success(mode === "signup" ? "Admin created." : "Signed in.");
      router.replace("/admin/dashboard");
      router.refresh();
    },
  });

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/30 px-4">
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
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
              {mode === "signup" && (
                <form.Field name="name">
                  {(field) => {
                    const isInvalid =
                      field.state.meta.isTouched && !field.state.meta.isValid;
                    return (
                      <Field data-invalid={isInvalid}>
                        <FieldLabel htmlFor="admin-name">Name</FieldLabel>
                        <Input
                          id="admin-name"
                          name={field.name}
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(event) => field.handleChange(event.target.value)}
                          aria-invalid={isInvalid}
                          placeholder="Admin name"
                        />
                        <FieldDescription>Displayed in the admin console.</FieldDescription>
                        {isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
                      </Field>
                    );
                  }}
                </form.Field>
              )}

              <form.Field name="email">
                {(field) => {
                  const isInvalid =
                    field.state.meta.isTouched && !field.state.meta.isValid;
                  return (
                    <Field data-invalid={isInvalid}>
                      <FieldLabel htmlFor="admin-email">Email</FieldLabel>
                      <Input
                        id="admin-email"
                        type="email"
                        name={field.name}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(event) => field.handleChange(event.target.value)}
                        aria-invalid={isInvalid}
                        placeholder="you@example.com"
                      />
                      {isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
                    </Field>
                  );
                }}
              </form.Field>

              <form.Field name="password">
                {(field) => {
                  const isInvalid =
                    field.state.meta.isTouched && !field.state.meta.isValid;
                  return (
                    <Field data-invalid={isInvalid}>
                      <FieldLabel htmlFor="admin-password">Password</FieldLabel>
                      <Input
                        id="admin-password"
                        type="password"
                        name={field.name}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(event) => field.handleChange(event.target.value)}
                        aria-invalid={isInvalid}
                        placeholder="At least 8 characters"
                      />
                      <FieldDescription>Minimum 8 characters.</FieldDescription>
                      {isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
                    </Field>
                  );
                }}
              </form.Field>
            </FieldGroup>

            {error && <p className="text-sm text-red-500">{error}</p>}
            <form.Subscribe selector={(state) => [state.isSubmitting]}>
              {([isSubmitting]) => (
                <Button type="submit" className="w-full" disabled={isSubmitting}>
                  {isSubmitting
                    ? "Please wait…"
                    : mode === "signup"
                      ? "Create admin"
                      : "Sign in"}
                </Button>
              )}
            </form.Subscribe>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
