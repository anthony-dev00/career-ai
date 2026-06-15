import { redirect } from "next/navigation";

import { getServerSession } from "@/lib/auth/server";
import { NewInterviewClient } from "@/components/interview/NewInterviewClient";

export default async function InterviewNewPage() {
  const session = await getServerSession();
  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  const fullName = session.user?.name ?? "";
  const [firstName, lastName] = (() => {
    const parts = fullName.trim().split(" ").filter(Boolean);
    if (parts.length === 0) return ["", ""];
    if (parts.length === 1) return [parts[0], ""];
    return [parts[0], parts.slice(1).join(" ")];
  })();

  return (
    <NewInterviewClient
      defaultFirstName={firstName}
      defaultLastName={lastName}
    />
  );
}
