"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowLeft } from "lucide-react";

// Client-side mirror of the server cooldown window. Used to start the
// countdown after a successful send so the user sees they have to wait
// before pressing the button again.
const COOLDOWN_SEC = 30;

export default function ForgotPasswordClient() {
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);

  // Countdown tick. Runs only while cooldownSec > 0.
  useEffect(() => {
    if (cooldownSec <= 0) return;
    const id = setInterval(() => {
      setCooldownSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [cooldownSec]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (cooldownSec > 0) return;
    setError(null);
    setSubmitted(false);
    setIsLoading(true);

    try {
      const res = await fetch("/api/auth/forget-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
        }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        if (res.status === 429) {
          const retryAfter =
            typeof body?.retryAfterSec === "number"
              ? Math.max(1, Math.ceil(body.retryAfterSec))
              : COOLDOWN_SEC;
          setCooldownSec(retryAfter);
          setError(
            body?.message ??
              `Please wait ${retryAfter} seconds before requesting another reset email.`,
          );
          return;
        }
        setError(body?.error ?? "Unable to send reset link.");
        return;
      }

      setSubmitted(true);
      setCooldownSec(COOLDOWN_SEC);
    } catch {
      setError("Unable to send reset link.");
    } finally {
      setIsLoading(false);
    }
  };

  const disabled = isLoading || cooldownSec > 0;
  const buttonLabel = isLoading
    ? "Sending..."
    : cooldownSec > 0
      ? `Resend in ${cooldownSec}s`
      : "Send link";

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="relative w-full max-w-[382px] overflow-hidden rounded-[16px] border border-[#c9cff8] bg-white/40 p-6 shadow-[0_20px_40px_rgba(15,23,42,0.15)] backdrop-blur-[50px] sm:p-10">
        <div className="relative z-10 flex flex-col gap-5">
          <Link
            href="/auth/signin"
            className="inline-flex h-14 w-14 items-center justify-center rounded-lg border border-[#c9cff8] bg-[#e4e7fb] text-[#335dd3]"
            aria-label="Back to sign in"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>

          <div className="w-full space-y-3">
            <h1 className="text-2xl font-semibold text-slate-900">
              Forgot password
            </h1>
            <p className="text-base leading-6 text-slate-700">
              Enter your registered email, and we&apos;ll send you a link to
              reset your password securely.
            </p>
          </div>

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="w-full space-y-2">
              <Label
                htmlFor="forgot-email"
                className="text-base font-medium text-slate-900"
              >
                Email
              </Label>
              <Input
                id="forgot-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="Enter registered email"
                required
                className="h-12 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-600"
              />
            </div>
            <Button
              type="submit"
              className="h-12 w-full rounded-lg bg-gradient-to-t from-[#1e3a8a] to-[#335dd3] text-white disabled:cursor-not-allowed disabled:opacity-70"
              disabled={disabled}
              aria-disabled={disabled}
            >
              {buttonLabel}
            </Button>

            {cooldownSec > 0 ? (
              <div
                role="status"
                aria-live="polite"
                className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
              >
                {submitted
                  ? `Reset link sent. You can request another in ${cooldownSec}s.`
                  : `Please wait ${cooldownSec}s before trying again.`}
              </div>
            ) : submitted ? (
              <p className="text-xs text-emerald-600">
                If the email exists, a reset link is on its way.
              </p>
            ) : null}

            {error && cooldownSec === 0 ? (
              <p className="text-xs text-red-500">{error}</p>
            ) : null}
          </form>
        </div>
      </div>
    </div>
  );
}
