"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Eye,
  EyeOff,
  FileText,
  Headphones,
  LayoutDashboard,
  Loader2,
  Mic,
  Sparkles,
} from "lucide-react";

import { signIn } from "@/lib/auth/client";
import { SsoProviderButton } from "@/components/auth/sso-provider-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type DiscoveryResult = {
  ssoRequired: true;
  provider?: string;
  ssoConfigId?: string;
  orgName?: string;
  passwordFallback?: boolean;
  enforceSSO?: boolean;
  multipleProviders?: boolean;
  ssoConfigs?: Array<{ provider: string; ssoConfigId: string }>;
};

type DiscoveryResponse = {
  ssoRequired?: boolean;
  userExists?: boolean;
} & Partial<DiscoveryResult>;

const features = [
  { icon: Headphones, text: "Continue your AI Interview practice" },
  { icon: LayoutDashboard, text: "Check your Readiness Dashboard" },
  { icon: Mic, text: "Resume your Speech Coach session" },
  { icon: FileText, text: "Review your Resume Builder progress" },
];

export default function SignInClient({
  reasonMessage,
}: {
  reasonMessage?: string | null;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [ssoResult, setSsoResult] = useState<DiscoveryResult | null>(null);
  const [userExists, setUserExists] = useState<boolean | null>(null);
  const [discovering, setDiscovering] = useState(false);
  const [discoveryDone, setDiscoveryDone] = useState(false);
  const discoveryAbortRef = useRef<AbortController | null>(null);

  const handleEmailBlur = async () => {
    discoveryAbortRef.current?.abort();
    if (!email || !email.includes("@")) {
      setSsoResult(null);
      setUserExists(null);
      setDiscoveryDone(false);
      return;
    }
    const controller = new AbortController();
    discoveryAbortRef.current = controller;
    setDiscovering(true);
    try {
      const res = await fetch("/api/auth/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
        signal: controller.signal,
      });
      if (res.ok) {
        const data = (await res.json()) as DiscoveryResponse;
        setSsoResult(data.ssoRequired ? (data as DiscoveryResult) : null);
        setUserExists(
          typeof data.userExists === "boolean" ? data.userExists : null,
        );
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      // Silently fall back to password-only login
    } finally {
      if (!controller.signal.aborted) {
        setDiscovering(false);
        setDiscoveryDone(true);
      }
    }
  };

  const ssoOnly =
    ssoResult?.enforceSSO === true && ssoResult?.passwordFallback === false;
  // Hide the password form when we know the account doesn't exist — no
  // point letting the user type a password we're about to reject anyway.
  const showPasswordForm =
    discoveryDone && !ssoOnly && userExists !== false;
  const ssoConfigs = ssoResult?.multipleProviders
    ? (ssoResult.ssoConfigs ?? [])
    : ssoResult?.ssoConfigId && ssoResult?.provider
      ? [{ provider: ssoResult.provider, ssoConfigId: ssoResult.ssoConfigId }]
      : [];

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setIsLoading(true);
    const response = await signIn(undefined, {
      email,
      password,
      redirect: false,
      callbackUrl: "/dashboard",
    });
    setIsLoading(false);
    if (!response?.ok) {
      if (response?.code === "sso_required" && response.ssoConfigId) {
        window.location.href = `/api/auth/sso/redirect?ssoConfigId=${encodeURIComponent(response.ssoConfigId)}`;
        return;
      }
      setError(response?.error ?? "Invalid email or password");
      return;
    }
    router.replace("/dashboard");
  };

  return (
    <main className="relative -mt-[96px] min-h-screen overflow-hidden bg-blue-950 pb-24 pt-[216px] text-white sm:pt-[240px]">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[760px] sm:h-[700px]"
        style={{
          background:
            "radial-gradient(ellipse 100.8% 41.4% at 50% 0%, rgba(30,64,175,0.5) 0%, rgba(30,64,175,0) 70%)",
        }}
      />

      <div className="relative mx-auto grid w-full max-w-[1240px] gap-10 px-6 lg:grid-cols-[minmax(0,587px)_minmax(0,593px)] lg:items-center lg:gap-[60px] xl:px-0">
        <section className="flex flex-col gap-8 lg:gap-10 lg:pt-4">
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-blue-100 bg-white px-4 py-2 shadow-sm">
            <Sparkles className="h-4 w-4 text-amber-400" strokeWidth={2.2} />
            <span className="bg-gradient-to-t from-blue-700 to-blue-900 bg-clip-text text-sm font-medium text-transparent">
              Welcome Back
            </span>
          </div>

          <div className="space-y-5">
            <h1 className="max-w-[540px] text-balance text-[42px] font-bold leading-[1.05] tracking-[-0.02em] text-white sm:text-[48px] md:text-[56px]">
              <span className="block">Your Career Confidence</span>
              <span className="block text-amber-400">Continues Here</span>
            </h1>

            <p className="max-w-[520px] text-[18px] leading-[26px] text-slate-200">
              Pick up right where you left off — your practice sessions,
              readiness score, and AI feedback are all waiting.
            </p>
          </div>

          <div className="space-y-4">
            {features.map(({ icon: Icon, text }, index) => (
              <div
                key={text}
                className="flex items-center gap-3 rounded-[10px] bg-white/6 px-4 py-3 ring-1 ring-white/6 backdrop-blur-sm"
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    index === 0 || index === 2
                      ? "bg-amber-400/20 text-amber-200"
                      : "bg-white/8 text-white"
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={2.1} />
                </div>
                <span className="text-sm font-medium text-white">{text}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="w-full">
          <div className="rounded-[20px] border border-blue-100 bg-amber-50 px-6 py-8 text-slate-900 shadow-[0_12px_40px_rgba(13,27,75,0.07)] sm:px-8 sm:py-10">
            <div className="mx-auto flex w-fit items-center justify-center gap-3 text-center">
              <Image
                src="/images/logo.png"
                alt="MyThorneAI"
                width={40}
                height={40}
                className="rounded-full"
                priority
              />
              <div className="flex flex-col items-center">
                <span className="text-[18px] font-bold leading-tight text-blue-800">
                  MyThorneAI
                </span>
                <span className="text-[11px] text-amber-700">
                  Career Readiness for Students in Transition
                </span>
              </div>
            </div>

            {reasonMessage && (
              <div
                role="alert"
                className="mt-6 rounded-[10px] border border-amber-300 bg-amber-100 px-4 py-3 text-sm font-medium text-amber-800"
              >
                {reasonMessage}
              </div>
            )}

            <h2 className="mt-8 text-[28px] font-bold leading-9 tracking-[-0.02em] text-slate-900">
              Log In
            </h2>

            {/* ── Step 1: Email input — always visible ── */}
            <div className="mt-5 space-y-2">
              <Label
                htmlFor="email"
                className="text-sm font-semibold text-slate-900"
              >
                Email Address
              </Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (discoveryDone) {
                    setDiscoveryDone(false);
                    setSsoResult(null);
                    setUserExists(null);
                  }
                }}
                onBlur={handleEmailBlur}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !discoveryDone) {
                    e.preventDefault();
                    handleEmailBlur();
                  }
                }}
                required
                placeholder="jane@example.com"
                className="h-[46px] rounded-[10px] border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 shadow-none focus-visible:ring-2 focus-visible:ring-blue-700/20"
              />
            </div>

            {/* ── Discovery loading indicator ── */}
            {discovering && (
              <div className="mt-3 flex items-center gap-2 text-sm text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Checking sign-in options…
              </div>
            )}

            {/* ── No account found — explicit UX hint instead of generic error ── */}
            {discoveryDone && userExists === false && !ssoResult && (
              <div
                role="alert"
                className="mt-4 rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                We couldn&apos;t find an account with that email. Double-check
                the spelling, or{" "}
                <Link
                  href="/book-demo"
                  className="font-semibold underline hover:text-red-800"
                >
                  request access
                </Link>
                .
              </div>
            )}

            {/* ── SSO detected: org banner ── */}
            {ssoResult && (
              <div className="mt-4 rounded-[10px] border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
                <span className="font-medium">{ssoResult.orgName}</span> uses
                single sign-on.
                {ssoOnly
                  ? " Sign in with your organization account below."
                  : " You can sign in with SSO or your password."}
              </div>
            )}

            {/* ── Step 2: SSO provider buttons (when detected) ── */}
            {ssoConfigs.length > 0 && (
              <div className="mt-5 flex flex-col gap-3">
                {ssoConfigs.map((config) => (
                  <SsoProviderButton
                    key={config.ssoConfigId}
                    provider={config.provider}
                    ssoConfigId={config.ssoConfigId}
                  />
                ))}
              </div>
            )}

            {/* ── OR divider (only when showing both SSO + password) ── */}
            {ssoConfigs.length > 0 && showPasswordForm && (
              <div className="mt-5 flex items-center gap-4">
                <span className="h-px flex-1 bg-slate-200" />
                <span className="text-[12px] font-normal tracking-[-0.01em] text-slate-500">
                  OR
                </span>
                <span className="h-px flex-1 bg-slate-200" />
              </div>
            )}

            {/* ── Step 3: Password form (shown after discovery, hidden when SSO-only) ── */}
            {showPasswordForm && (
              <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
                <div className="space-y-2">
                  <Label
                    htmlFor="password"
                    className="text-sm font-semibold text-slate-900"
                  >
                    Password
                  </Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      placeholder="Enter your password"
                      className="h-[46px] rounded-[10px] border border-slate-200 bg-white pr-11 text-sm text-slate-900 placeholder:text-slate-400 shadow-none focus-visible:ring-2 focus-visible:ring-blue-700/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-600"
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                    >
                      {showPassword ? (
                        <EyeOff className="h-5 w-5" />
                      ) : (
                        <Eye className="h-5 w-5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <label className="flex items-center gap-2 text-sm text-slate-600">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(event) => setRememberMe(event.target.checked)}
                      className="h-4 w-4 rounded-[2px] border border-amber-400 accent-amber-400"
                    />
                    Remember me
                  </label>
                  <Link
                    href="/auth/forgot-password"
                    className="text-sm font-semibold text-amber-500 transition hover:text-amber-600"
                  >
                    Forgot password?
                  </Link>
                </div>

                {error && (
                  <p role="alert" className="text-sm text-red-500">
                    {error}
                  </p>
                )}

                <Button
                  type="submit"
                  className="h-[54px] w-full rounded-[8px] bg-gradient-to-t from-blue-900 to-blue-700 text-base font-medium text-slate-50 shadow-none transition hover:opacity-95"
                  disabled={isLoading || discovering}
                >
                  {isLoading ? (
                    "Signing in..."
                  ) : (
                    <>
                      Log in
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </>
                  )}
                </Button>
              </form>
            )}

            {/* ── Prompt to enter email (before discovery) ── */}
            {!discoveryDone && !discovering && (
              <p className="mt-5 text-center text-sm text-slate-500">
                Enter your email to see your sign-in options.
              </p>
            )}

            <p className="mt-4 text-center text-[12px] leading-[18px] text-slate-500">
              By continuing, you agree to our{" "}
              <Link
                href="/privacy"
                className="font-semibold text-amber-500 hover:underline"
              >
                Privacy &amp; Cookie Policy
              </Link>{" "}
              and{" "}
              <Link
                href="/terms"
                className="font-semibold text-amber-500 hover:underline"
              >
                Terms &amp; Conditions
              </Link>
              .
            </p>

            <div className="mt-5 h-px w-full bg-slate-200" />

            <p className="mt-4 text-center text-sm text-slate-600">
              Don&apos;t have an account?{" "}
              <Link
                href="/book-demo"
                className="font-semibold text-amber-500 transition hover:text-amber-600"
              >
                Request a demo
              </Link>
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
