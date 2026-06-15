import { redirect } from "next/navigation";

import { getServerSession } from "@/lib/auth/server";
import { SpeechCoachClient } from "@/components/speech/SpeechCoachClient";

export default async function SpeechCoachPage() {
  const session = await getServerSession();
  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  return <SpeechCoachClient />;
}
