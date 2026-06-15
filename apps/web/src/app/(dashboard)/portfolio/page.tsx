import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth/server";
import { getStudentPortfolio, getPortfolioSuggestions } from "@/lib/portfolio/queries";
import { PortfolioPage } from "@/components/portfolio/PortfolioPage";
import { PortfolioInstUIProvider } from "@/components/portfolio/PortfolioInstUIProvider";

export const metadata = { title: "My Portfolio | ThorneAI" };

export default async function PortfolioRoute() {
  const { userId, session } = await getUser();
  if (!userId) redirect("/login");

  const role = session?.user?.organizationRole ?? "STUDENT";

  if (role === "TEACHER" || role === "ORG_ADMIN") {
    redirect("/dashboard");
  }

  const portfolio = await getStudentPortfolio(userId);
  const suggestions = await getPortfolioSuggestions(userId, portfolio.items);

  return (
    <PortfolioInstUIProvider>
      <PortfolioPage portfolio={portfolio} suggestions={suggestions} />
    </PortfolioInstUIProvider>
  );
}
