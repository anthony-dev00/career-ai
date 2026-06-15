import { redirect } from "next/navigation";

import { getServerSession } from "@/lib/auth/server";
import { HelpClient } from "./HelpClient";

export const dynamic = "force-dynamic";

export default async function HelpPage() {
  const session = await getServerSession();

  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  return (
    <HelpClient
      userName={session.user.name ?? "There"}
      userEmail={session.user.email ?? ""}
    />
  );
}
