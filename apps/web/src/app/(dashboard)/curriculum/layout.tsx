import { CurriculumQueryProvider } from "@/components/curriculum/curriculum-query-provider";
import { CurriculumShell } from "@/components/curriculum/CurriculumShell";

export default async function CurriculumLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <CurriculumQueryProvider>
      <CurriculumShell>{children}</CurriculumShell>
    </CurriculumQueryProvider>
  );
}
