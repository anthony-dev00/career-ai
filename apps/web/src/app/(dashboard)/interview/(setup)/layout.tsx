import type { PropsWithChildren } from "react";
import { redirect } from "next/navigation";

import { ModuleSetupShell } from "@/components/ai-modules/ModuleSetupShell";
import { getServerSession } from "@/lib/auth/server";
import { InterviewTabs } from "./InterviewTabs";

export const dynamic = "force-dynamic";

export default async function InterviewLayout({ children }: PropsWithChildren) {
  const session = await getServerSession();
  if (!session?.user?.id) {
    redirect("/auth/signin");
  }
  return (
    <ModuleSetupShell
      title="AI Interview"
      description="Practice realistic mock interviews with AI-powered coaching. Get personalised feedback to boost your confidence."
      tabs={<InterviewTabs />}
    >
      {children}
    </ModuleSetupShell>
  );
}
