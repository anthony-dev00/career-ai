import { redirect } from "next/navigation";
import { getUser } from "@/utils/auth";
import { JoinClassClient } from "@/components/curriculum/join-class-client";
import { normalizeJoinCode } from "@/lib/curriculum/join-code";

interface PageProps {
  searchParams: Promise<{ code?: string | string[] }>;
}

export default async function JoinClassPage({ searchParams }: PageProps) {
  const { code: rawCode } = await searchParams;
  const code = normalizeJoinCode(rawCode);
  const { userId } = await getUser();

  if (!userId) {
    const callbackUrl = `/curriculum/join${code ? `?code=${encodeURIComponent(code)}` : ""}`;
    redirect(`/auth/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }

  return <JoinClassClient initialCode={code} />;
}
