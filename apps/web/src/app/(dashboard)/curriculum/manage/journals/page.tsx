import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth/server";
import { JournalsPageClient } from "@/components/curriculum/manage/JournalsPageClient";

export default async function JournalsPage() {
  const { userId, session } = await getUser();
  if (!userId) redirect("/login");

  const role = session?.user?.organizationRole ?? "STUDENT";

  if (role !== "TEACHER" && role !== "ORG_ADMIN") {
    redirect("/curriculum/browse");
  }

  return <JournalsPageClient />;
}
