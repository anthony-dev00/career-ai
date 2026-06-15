"use client";

import { useEffect } from "react";
import { useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required."),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters.")
      .max(128, "New password must be at most 128 characters.")
      .refine((v) => /\S/.test(v), "New password cannot be all whitespace."),
    confirmPassword: z.string().min(1, "Please confirm your new password."),
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: "New password must be different from current password.",
    path: ["newPassword"],
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

type PasswordFormValues = {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
};

type AdminPasswordDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function AdminPasswordDialog({ open, onOpenChange }: AdminPasswordDialogProps) {
  const router = useRouter();

  const mutation = useMutation({
    mutationFn: async (values: Pick<PasswordFormValues, "currentPassword" | "newPassword">) => {
      const res = await fetch("/api/admin/me/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { error?: string })?.error ?? "Failed to change password.");
      }
    },
    onSuccess: () => {
      toast.success("Password changed. Please log in again.");
      onOpenChange(false);
      router.replace("/admin/login");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to change password.");
    },
  });

  const form = useForm({
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
    validators: {
      onSubmit: passwordSchema,
    },
    onSubmit: async ({ value }) => {
      mutation.mutate({
        currentPassword: value.currentPassword,
        newPassword: value.newPassword,
      });
    },
  });

  useEffect(() => {
    if (open) {
      form.reset();
      mutation.reset();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleOpenChange = (next: boolean) => {
    if (mutation.isPending) return;
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change Password</DialogTitle>
          <DialogDescription>
            You will be signed out after changing your password.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void form.handleSubmit();
          }}
          className="space-y-4 py-2"
        >
          <form.Field name="currentPassword">
            {(field) => (
              <div className="space-y-1.5">
                <Label htmlFor="current-password">Current Password</Label>
                <PasswordInput
                  id="current-password"
                  autoComplete="current-password"
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  disabled={mutation.isPending}
                />
                {field.state.meta.errors.length > 0 && (
                  <p className="text-xs text-destructive">
                    {typeof field.state.meta.errors[0] === "object" && field.state.meta.errors[0] !== null && "message" in field.state.meta.errors[0]
                      ? String((field.state.meta.errors[0] as { message: string }).message)
                      : String(field.state.meta.errors[0])}
                  </p>
                )}
              </div>
            )}
          </form.Field>

          <form.Field name="newPassword">
            {(field) => (
              <div className="space-y-1.5">
                <Label htmlFor="new-password">New Password</Label>
                <PasswordInput
                  id="new-password"
                  autoComplete="new-password"
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  disabled={mutation.isPending}
                  maxLength={128}
                />
                <form.Subscribe selector={(s) => s.values.currentPassword}>
                  {(currentPassword) =>
                    currentPassword && field.state.value && currentPassword === field.state.value ? (
                      <p className="text-xs text-destructive">
                        New password must be different from current password.
                      </p>
                    ) : field.state.meta.errors.length > 0 ? (
                      <p className="text-xs text-destructive">
                        {typeof field.state.meta.errors[0] === "object" && field.state.meta.errors[0] !== null && "message" in field.state.meta.errors[0]
                          ? String((field.state.meta.errors[0] as { message: string }).message)
                          : String(field.state.meta.errors[0])}
                      </p>
                    ) : null
                  }
                </form.Subscribe>
              </div>
            )}
          </form.Field>

          <form.Field name="confirmPassword">
            {(field) => (
              <div className="space-y-1.5">
                <Label htmlFor="confirm-password">Confirm New Password</Label>
                <PasswordInput
                  id="confirm-password"
                  autoComplete="new-password"
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  disabled={mutation.isPending}
                  maxLength={128}
                />
                {field.state.meta.errors.length > 0 && (
                  <p className="text-xs text-destructive">
                    {typeof field.state.meta.errors[0] === "object" && field.state.meta.errors[0] !== null && "message" in field.state.meta.errors[0]
                      ? String((field.state.meta.errors[0] as { message: string }).message)
                      : String(field.state.meta.errors[0])}
                  </p>
                )}
              </div>
            )}
          </form.Field>

          <form.Subscribe selector={(s) => s.values}>
            {(values) => (
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  sound="swoosh"
                  onClick={() => onOpenChange(false)}
                  disabled={mutation.isPending}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={
                    mutation.isPending ||
                    !values.currentPassword ||
                    !values.newPassword ||
                    !values.confirmPassword ||
                    values.currentPassword === values.newPassword
                  }
                >
                  {mutation.isPending ? "Changing…" : "Change Password"}
                </Button>
              </DialogFooter>
            )}
          </form.Subscribe>
        </form>
      </DialogContent>
    </Dialog>
  );
}
