import type { PropsWithChildren } from "react";
import { redirect } from "next/navigation";

import { getServerSession } from "@/lib/auth/server";
import { getCVBuilderSetupHeroSummary } from "@/lib/cv/setup-hero";
import { CVBuilderShell } from "./CVBuilderShell";

export default async function CVBuilderLayout({
  children,
}: PropsWithChildren) {
  // Defence-in-depth: the (dashboard) group layout already gates auth, but
  // we keep an explicit check here so a misconfigured group never silently
  // exposes the builder.
  const session = await getServerSession();
  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  const heroSummary = await getCVBuilderSetupHeroSummary(session.user.id);

  return <CVBuilderShell heroSummary={heroSummary}>{children}</CVBuilderShell>;
}
