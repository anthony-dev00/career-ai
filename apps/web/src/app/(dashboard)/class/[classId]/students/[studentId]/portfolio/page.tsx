import { redirect, notFound } from "next/navigation";
import { getUser } from "@/lib/auth/server";
import { getStudentPortfolioForTeacher } from "@/lib/portfolio/queries";
import { PortfolioReadOnlyView } from "@/components/portfolio/PortfolioReadOnlyView";
import { PortfolioInstUIProvider } from "@/components/portfolio/PortfolioInstUIProvider";

export async function generateMetadata() {
  return { title: "Student Portfolio | ThorneAI" };
}

export default async function TeacherStudentPortfolioPage({
  params,
}: {
  params: Promise<{ classId: string; studentId: string }>;
}) {
  const { classId, studentId } = await params;
  const { userId, session } = await getUser();
  if (!userId) redirect("/login");

  const role = session?.user?.organizationRole ?? "STUDENT";
  if (role !== "TEACHER" && role !== "ORG_ADMIN") redirect("/dashboard");

  const portfolio = await getStudentPortfolioForTeacher(userId, studentId, classId);
  if (!portfolio) notFound();

  return (
    <PortfolioInstUIProvider>
      <PortfolioReadOnlyView
        portfolio={portfolio}
        backHref={`/class/${classId}/students`}
        backLabel="Back to Students"
      />
    </PortfolioInstUIProvider>
  );
}
