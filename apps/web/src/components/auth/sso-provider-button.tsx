import { providerLabel } from "@/lib/sso/provider-paths";
import { cn } from "@/lib/utils";

/* ---------- provider icons (inline SVG) ---------- */

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg className={cn("h-5 w-5", className)} viewBox="0 0 24 24">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  );
}

function MicrosoftIcon({ className }: { className?: string }) {
  return (
    <svg className={cn("h-5 w-5", className)} viewBox="0 0 24 24">
      <rect x="1" y="1" width="10" height="10" fill="#F25022" />
      <rect x="13" y="1" width="10" height="10" fill="#7FBA00" />
      <rect x="1" y="13" width="10" height="10" fill="#00A4EF" />
      <rect x="13" y="13" width="10" height="10" fill="#FFB900" />
    </svg>
  );
}

function DefaultSsoIcon({ className }: { className?: string }) {
  return (
    <svg
      className={cn("h-5 w-5", className)}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

const PROVIDER_ICONS: Record<string, React.FC<{ className?: string }>> = {
  GOOGLE_OIDC: GoogleIcon,
  MICROSOFT_OIDC: MicrosoftIcon,
};

/* ---------- component ---------- */

type SsoProviderButtonProps = {
  provider: string;
  ssoConfigId: string;
  callbackPath?: string;
  variant?: "continue" | "accept";
  className?: string;
};

export function SsoProviderButton({
  provider,
  ssoConfigId,
  callbackPath,
  variant = "continue",
  className,
}: SsoProviderButtonProps) {
  const label = providerLabel(provider);
  const Icon = PROVIDER_ICONS[provider] ?? DefaultSsoIcon;
  const verb = variant === "accept" ? "Accept" : "Continue";

  let href = `/api/auth/sso/redirect?ssoConfigId=${encodeURIComponent(ssoConfigId)}`;
  if (callbackPath) {
    href += `&callbackPath=${encodeURIComponent(callbackPath)}`;
  }

  return (
    <a
      href={href}
      className={cn(
        "flex h-[49px] w-full items-center justify-center gap-3 rounded-full border border-blue-100 bg-white text-base font-medium text-slate-700 transition hover:bg-slate-50",
        className,
      )}
    >
      <Icon />
      {verb} with {label}
    </a>
  );
}
