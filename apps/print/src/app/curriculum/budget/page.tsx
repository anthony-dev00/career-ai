import { getDocFromCacheWithDiskFallback } from "@/lib/docCache";

// ── Types (inlined to avoid cross-package dependency in print app) ─────────────

interface BudgetCategory {
  id: string;
  label: string;
  monthlyAmount: number;
  color?: string;
}

interface FinancialPlanDoc {
  monthlyIncome: number;
  categories: BudgetCategory[];
  lastUpdated: string;
}

/**
 * Format a numeric amount as US dollar currency with no fractional digits.
 *
 * @param value - The amount in dollars to format
 * @returns The formatted USD string with zero decimal places (for example, "$1,234")
 */

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

/**
 * Render a print-friendly budget plan page based on a financial plan document.
 *
 * Loads the document identified by `docId`, then displays monthly income, total expenses,
 * surplus or deficit, an expense breakdown by category (with percent of income), and the
 * document's last-updated date. If `docId` is missing or the document is not found or invalid,
 * a styled error message is rendered instead.
 *
 * @param searchParams - A promise that resolves to an object containing an optional `docId` used to locate the financial plan document.
 * @returns A React element containing a print-optimized budget overview or an error paragraph when the document cannot be loaded.
 */

export default async function BudgetPrintPage({
  searchParams,
}: {
  searchParams: Promise<{ docId?: string }>;
}) {
  const { docId } = await searchParams;

  if (!docId) {
    return <p className="p-8 text-red-600">Missing docId parameter.</p>;
  }

  const doc = getDocFromCacheWithDiskFallback(docId) as FinancialPlanDoc | null;

  if (!doc || typeof doc.monthlyIncome !== "number") {
    return <p className="p-8 text-red-600">Document expired or not found.</p>;
  }

  const categories = Array.isArray(doc.categories) ? doc.categories : [];
  const activeCategories = categories.filter((c) => c.monthlyAmount > 0);
  const totalExpenses = categories.reduce((sum, c) => sum + (c.monthlyAmount ?? 0), 0);
  const surplus = doc.monthlyIncome - totalExpenses;

  return (
    <div className="budget-print p-8 text-sm text-black max-w-[210mm] mx-auto">
      {/* Header */}
      <header className="mb-8 border-b-2 border-gray-800 pb-4">
        <h1 className="text-xl font-bold text-black">Budget Plan</h1>
        <p className="text-xs text-gray-500 mt-0.5">Monthly Budget Overview</p>
      </header>

      {/* Income summary */}
      <section className="mb-6">
        <h2 className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-3">Summary</h2>
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded border border-gray-200 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">Monthly Income</p>
            <p className="mt-1 text-base font-bold text-black">{formatCurrency(doc.monthlyIncome)}</p>
          </div>
          <div className="rounded border border-gray-200 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">Total Expenses</p>
            <p className="mt-1 text-base font-bold text-black">{formatCurrency(totalExpenses)}</p>
          </div>
          <div className={`rounded border p-3 ${surplus >= 0 ? "border-green-300 bg-green-50" : "border-red-300 bg-red-50"}`}>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
              {surplus >= 0 ? "Surplus" : "Deficit"}
            </p>
            <p className={`mt-1 text-base font-bold ${surplus >= 0 ? "text-green-700" : "text-red-700"}`}>
              {formatCurrency(Math.abs(surplus))}
            </p>
          </div>
        </div>
      </section>

      {/* Category breakdown */}
      {activeCategories.length > 0 && (
        <section className="mb-6">
          <h2 className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-3">Expense Breakdown</h2>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-gray-300">
                <th className="py-1.5 text-left text-xs font-semibold text-gray-500 uppercase">Category</th>
                <th className="py-1.5 text-right text-xs font-semibold text-gray-500 uppercase">Monthly Amount</th>
                <th className="py-1.5 text-right text-xs font-semibold text-gray-500 uppercase w-20">% of Income</th>
              </tr>
            </thead>
            <tbody>
              {activeCategories.map((cat) => (
                <tr key={cat.id} className="border-b border-gray-100">
                  <td className="py-1.5 text-black">{cat.label}</td>
                  <td className="py-1.5 text-right text-black font-medium">{formatCurrency(cat.monthlyAmount)}</td>
                  <td className="py-1.5 text-right text-gray-600">
                    {doc.monthlyIncome > 0
                      ? `${Math.round((cat.monthlyAmount / doc.monthlyIncome) * 100)}%`
                      : "—"}
                  </td>
                </tr>
              ))}
              <tr className="border-t-2 border-gray-400 font-semibold">
                <td className="py-1.5 text-black">Total</td>
                <td className="py-1.5 text-right text-black">{formatCurrency(totalExpenses)}</td>
                <td className="py-1.5 text-right text-gray-600">
                  {doc.monthlyIncome > 0
                    ? `${Math.round((totalExpenses / doc.monthlyIncome) * 100)}%`
                    : "—"}
                </td>
              </tr>
            </tbody>
          </table>
        </section>
      )}

      {/* Footer */}
      <footer className="mt-10 border-t border-gray-200 pt-3">
        <p className="text-xs text-gray-400">
          Last updated: {new Date(doc.lastUpdated).toLocaleDateString(undefined, { dateStyle: "long" })}
        </p>
      </footer>
    </div>
  );
}
