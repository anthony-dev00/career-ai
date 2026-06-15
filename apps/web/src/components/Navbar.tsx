import Link from "next/link";
import { getSessionFromCookies } from "@/lib/auth";
import NavbarClient from "./NavbarClient";

export async function Navbar() {
  const session = await getSessionFromCookies("user");

  return (
    <header className="pointer-events-none sticky top-6 left-0 right-0 z-50 flex justify-center px-4 sm:px-6">
      <div className="pointer-events-auto flex w-full max-w-[1100px] items-center gap-3 overflow-visible rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-[0_8px_30px_rgba(15,23,42,0.1)] sm:px-6 sm:py-3.5 lg:gap-6 lg:px-8">
        <Link
          href="/"
          className="flex min-w-0 shrink-0 items-center"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/mythorneai-logo.png"
            alt="MyThorneAI — Career Readiness Training for Students in Transition"
            className="h-[40px] w-auto sm:h-[44px] lg:h-[48px]"
          />
        </Link>

        <div className="flex min-w-0 flex-1 items-center justify-end">
          <NavbarClient session={session} />
        </div>
      </div>
    </header>
  );
}
