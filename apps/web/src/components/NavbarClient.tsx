"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useLayoutEffect } from "react";

import { playSwoosh } from "@/lib/sound";
import { Menu } from "lucide-react";

import type { AuthSession } from "@/lib/auth";
import { signOut, useSession } from "@/lib/auth/client";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from "@/components/ui/sheet";

const NAV_LINKS = [
  { href: "/about", label: "About us" },
  { href: "/features", label: "Features" },
  { href: "/how-it-works", label: "How It Works" },
  { href: "/contact", label: "Contact" },
];

interface NavbarClientProps {
  session: AuthSession | null;
}

export default function NavbarClient({ session: sessionProp }: NavbarClientProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();

  useLayoutEffect(() => {
    if (menuOpen) playSwoosh();
  }, [menuOpen]);

  const { data: sessionData, status } = useSession();
  const session = status === "loading" ? sessionProp : sessionData;

  const handleSignOut = async () => {
    setIsLoading(true);
    await signOut({ callbackUrl: "/" });
    setIsLoading(false);
  };

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");

  return (
    <>
      <nav className="pointer-events-auto hidden min-w-0 flex-1 items-center justify-center gap-6 px-4 xl:gap-10 lg:flex">
        {NAV_LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={`relative text-base font-medium transition-colors hover:text-[var(--marketing-blue-900)] ${
              isActive(link.href)
                ? "text-[var(--marketing-blue-900)]"
                : "text-[var(--marketing-blue-700)]"
            }`}
          >
            {link.label}
            {isActive(link.href) && (
              <span className="absolute -bottom-0.5 left-0 h-[3px] w-full rounded-full bg-[var(--marketing-blue-700)]" />
            )}
          </Link>
        ))}
      </nav>

      {/* Auth buttons + hamburger — right-aligned */}
      <div className="relative z-10 ml-auto flex shrink-0 items-center gap-3 md:gap-4">

        {session ? (
          <div className="flex items-center gap-2 sm:gap-3">
            <Link href="/dashboard">
              <Button
                variant="ghost"
                className="hidden h-10 px-3 text-sm font-medium text-[var(--marketing-blue-700)] hover:bg-blue-50 hover:text-[var(--marketing-blue-900)] sm:px-5 md:inline-flex"
              >
                Dashboard
              </Button>
            </Link>
            <span className="hidden max-w-[140px] truncate text-sm font-medium text-slate-600 xl:max-w-[200px] lg:inline">
              {session.user?.name ?? session.user?.email}
            </span>
            <Button
              variant="ghost"
              onClick={handleSignOut}
              disabled={isLoading}
              className="hidden h-10 px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 sm:px-5 md:inline-flex"
            >
              {isLoading ? "Signing out..." : "Sign out"}
            </Button>
          </div>
        ) : (
          <>
            <Link href="/auth/signin">
              <Button
                variant="ghost"
                className="hidden h-10 px-3 text-sm font-medium text-[var(--marketing-blue-700)] hover:bg-blue-50 hover:text-[var(--marketing-blue-900)] sm:px-4 md:inline-flex"
              >
                Log in
              </Button>
            </Link>
            <Link href="/book-demo">
              <Button className="gold-glow-ring hidden h-10 rounded-xl bg-[var(--marketing-navy)] px-4 text-sm font-medium text-white shadow-none hover:bg-[var(--marketing-blue-900)] sm:h-11 sm:px-6 md:inline-flex">
                Book a Demo
              </Button>
            </Link>
          </>
        )}

        {/* Hamburger menu — visible below lg */}
        <Button
          variant="ghost"
          size="icon"
          sound="none"
          onClick={() => setMenuOpen(true)}
          aria-label="Open menu"
          className="h-10 w-10 text-[var(--marketing-blue-900)] hover:bg-slate-100 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </Button>
      </div>

      {/* Mobile navigation sheet */}
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="right" className="w-[280px] border-white/10 bg-[#020617] sm:max-w-[280px]">
          <SheetTitle className="sr-only">Navigation menu</SheetTitle>
          <nav className="mt-6 flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className={`flex min-h-[44px] items-center rounded-lg px-4 text-base font-medium transition-colors hover:bg-white/10 hover:text-[var(--marketing-gold)] ${
                  isActive(link.href)
                    ? "text-[var(--marketing-gold)] bg-white/5"
                    : "text-white"
                }`}
              >
                {link.label}
              </Link>
            ))}

            <div className="my-3 h-px bg-white/10" />

            {session ? (
              <>
                <Link
                  href="/dashboard"
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-[44px] items-center rounded-lg px-4 text-base font-medium text-white transition-colors hover:bg-white/10"
                >
                  Dashboard
                </Link>
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    handleSignOut();
                  }}
                  disabled={isLoading}
                  className="flex min-h-[44px] items-center rounded-lg px-4 text-base font-medium text-white/60 transition-colors hover:bg-white/10 hover:text-white"
                >
                  {isLoading ? "Signing out..." : "Sign out"}
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/auth/signin"
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-[44px] items-center rounded-lg px-4 text-base font-medium text-white transition-colors hover:bg-white/10"
                >
                  Sign In
                </Link>
                <Link
                  href="/book-demo"
                  onClick={() => setMenuOpen(false)}
                  className="gold-glow-ring flex min-h-[44px] items-center justify-center rounded-lg bg-[var(--marketing-navy)] px-4 py-3 text-base font-medium text-white transition-colors hover:bg-[var(--marketing-blue-900)]"
                >
                  Book a Demo
                </Link>
              </>
            )}
          </nav>
        </SheetContent>
      </Sheet>
    </>
  );
}
