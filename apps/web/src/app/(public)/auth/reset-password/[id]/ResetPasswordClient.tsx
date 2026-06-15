"use client";

import { useState } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowLeft } from "lucide-react";

type ResetPasswordClientProps = {
  tokenId: string;
  expired: boolean;
};

export default function ResetPasswordClient({
  tokenId,
  expired,
}: ResetPasswordClientProps) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSuccess(false);

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: tokenId,
          password,
        }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body?.error ?? "Unable to reset password.");
        return;
      }

      setSuccess(true);
      setPassword("");
      setConfirmPassword("");
    } catch {
      setError("Unable to reset password.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="relative w-full max-w-[460px] overflow-hidden rounded-[16px] border border-[#c9cff8] bg-white/40 p-6 shadow-[0_20px_40px_rgba(15,23,42,0.15)] backdrop-blur-[50px] sm:p-10">
        <div className="relative z-10 space-y-5">
          <Link
            href="/auth/signin"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#c9cff8] bg-[#e4e7fb] text-[#335dd3]"
            aria-label="Back to sign in"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>

          <div className="space-y-2">
            <h1 className="text-2xl font-semibold text-slate-900">
              Reset password
            </h1>
            <p className="text-sm leading-6 text-slate-600">
              {expired
                ? "This reset link is invalid or expired."
                : "Enter a new password for your account."}
            </p>
          </div>

          {expired ? (
            <div className="space-y-4">
              <Link
                href="/auth/forgot-password"
                className="inline-block text-sm font-semibold text-[#335dd3] hover:text-[#1e3a8a]"
              >
                Request a new reset link
              </Link>
            </div>
          ) : (
            <form className="space-y-4" onSubmit={handleSubmit}>
              <div className="space-y-2">
                <Label htmlFor="password" className="text-sm text-slate-900">
                  New password
                </Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter new password"
                  minLength={8}
                  required
                  className="h-12 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-500"
                />
              </div>
              <div className="space-y-2">
                <Label
                  htmlFor="confirm-password"
                  className="text-sm text-slate-900"
                >
                  Confirm password
                </Label>
                <Input
                  id="confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Re-enter new password"
                  minLength={8}
                  required
                  className="h-12 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-500"
                />
              </div>
              <Button
                type="submit"
                className="h-12 w-full rounded-lg bg-gradient-to-t from-[#1e3a8a] to-[#335dd3] text-white"
                disabled={isLoading}
              >
                {isLoading ? "Resetting..." : "Reset password"}
              </Button>
              {error ? <p className="text-xs text-red-500">{error}</p> : null}
              {success ? (
                <p className="text-xs text-emerald-600">
                  Password reset successfully. You can now sign in.
                </p>
              ) : null}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
