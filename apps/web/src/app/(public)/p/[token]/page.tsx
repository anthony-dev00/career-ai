import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getStudentPortfolio } from "@/lib/portfolio/queries";
import { PortfolioReadOnlyView } from "@/components/portfolio/PortfolioReadOnlyView";

export const dynamic = "force-dynamic";

// Shared lookup — only matches the settings sentinel that is explicitly
// marked public. Prevents any other CUSTOM item with a publicToken field
// from satisfying the query and exposing student identity.
async function findPublicPortfolioSettings(token: string) {
  return prisma.studentPortfolioItem.findFirst({
    where: {
      itemType: "CUSTOM",
      content: {
        path: ["__isSettings"],
        equals: true,
      },
      AND: [
        { content: { path: ["shareScope"], equals: "public" } },
        { content: { path: ["publicToken"], equals: token } },
      ],
    },
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const settingsItem = await findPublicPortfolioSettings(token);

  // No identity revealed if the token doesn't resolve to a public portfolio
  if (!settingsItem) return { title: "Portfolio | ThorneAI" };

  const student = await prisma.user.findUnique({
    where: { id: settingsItem.studentId },
    select: { name: true },
  });

  // Only use name — never fall back to email in a public context
  return {
    title: student?.name
      ? `${student.name}'s Portfolio | ThorneAI`
      : "Portfolio | ThorneAI",
  };
}

export default async function PublicPortfolioPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const settingsItem = await findPublicPortfolioSettings(token);

  if (!settingsItem) notFound();

  const portfolio = await getStudentPortfolio(settingsItem.studentId);

  return <PortfolioReadOnlyView portfolio={portfolio} isPublic />;
}
