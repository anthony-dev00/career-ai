"use client";

import { ReactNode, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

import { useSession } from "@/lib/auth/client";

const protectedPrefixes = ["/dashboard", "/cv", "/speech", "/simulations", "/interview"];

interface SessionProviderProps {
  children: ReactNode;
}

export default function SessionProvider({ children }: SessionProviderProps) {
  const { status } = useSession();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!pathname || status === "loading") return;

    const isProtected = protectedPrefixes.some((prefix) => pathname.startsWith(prefix));
    if (isProtected && status === "unauthenticated") {
      const callbackUrl = encodeURIComponent(pathname);
      router.replace(`/auth/signin?callbackUrl=${callbackUrl}`);
    }
  }, [pathname, router, status]);

  return children;
}
