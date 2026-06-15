import { getDocFromCacheWithDiskFallback } from "@/lib/docCache";

// ── Types (inlined to avoid cross-package dependency in print app) ─────────────

type GoalPlanSectionType = "text" | "list" | "timeline" | "checklist";

interface GoalPlanListItem { id: string; text: string }
interface GoalPlanTimelineEntry { id: string; date: string; description: string }
interface GoalPlanChecklistItem { id: string; text: string; checked: boolean; deadline?: string }

interface GoalPlanSectionBase { id: string; label: string }
type GoalPlanSection =
  | (GoalPlanSectionBase & { type: "text"; value: string })
  | (GoalPlanSectionBase & { type: "list"; value: GoalPlanListItem[] })
  | (GoalPlanSectionBase & { type: "timeline"; value: GoalPlanTimelineEntry[] })
  | (GoalPlanSectionBase & { type: "checklist"; value: GoalPlanChecklistItem[] });

interface GoalPlanMilestone { id: string; title: string; dueDate?: string; completed: boolean }

interface GoalPlanDoc {
  templateType: string;
  title: string;
  sections: GoalPlanSection[];
  milestones: GoalPlanMilestone[];
  lastUpdated: string;
}

/**
 * Renders a text section as a paragraph when the section has non-empty text.
 *
 * @param section - The text section to render; expected to include a `value` string.
 * @returns A paragraph element containing the section's text, or `null` if the text is empty or only whitespace.
 */

function TextSection({ section }: { section: GoalPlanSectionBase & { type: "text"; value: string } }) {
  if (!section.value?.trim()) return null;
  return <p className="text-sm text-black whitespace-pre-wrap">{section.value}</p>;
}

/**
 * Render a numbered ordered list for a section of type `"list"`.
 *
 * Filters out items whose `text` is empty or only whitespace and renders the remaining
 * items as a numbered list with each item's text and an index badge.
 *
 * @param section - The `list` section containing `value` array of items; items with empty or whitespace-only `text` are omitted.
 * @returns A JSX element containing the ordered list of items, or `null` if no items remain after filtering.
 */
function ListSection({ section }: { section: GoalPlanSectionBase & { type: "list"; value: GoalPlanListItem[] } }) {
  const items = section.value.filter((i) => i.text?.trim());
  if (items.length === 0) return null;
  return (
    <ol className="list-none m-0 p-0 space-y-1">
      {items.map((item, idx) => (
        <li key={item.id} className="flex items-start gap-2 text-sm text-black">
          <span className="flex-shrink-0 flex h-5 w-5 items-center justify-center rounded-full bg-gray-200 text-[10px] font-bold text-gray-700">
            {idx + 1}
          </span>
          <span>{item.text}</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * Renders a two-column timeline table for a timeline section.
 *
 * Renders only entries whose `description` is non-empty; each row shows the entry date (formatted as short month, day, year or `—` when missing) and its description.
 *
 * @param section - The timeline section containing `value` entries to display.
 * @returns A table element with "Date" and "Description" columns, or `null` if there are no displayable entries.
 */
function TimelineSection({ section }: { section: GoalPlanSectionBase & { type: "timeline"; value: GoalPlanTimelineEntry[] } }) {
  const entries = section.value.filter((e) => e.description?.trim());
  if (entries.length === 0) return null;
  return (
    <table className="w-full text-sm border-collapse">
      <thead>
        <tr className="border-b border-gray-300">
          <th className="py-1 pr-4 text-left text-xs font-semibold text-gray-500 uppercase w-28">Date</th>
          <th className="py-1 text-left text-xs font-semibold text-gray-500 uppercase">Description</th>
        </tr>
      </thead>
      <tbody>
        {entries.map((entry) => (
          <tr key={entry.id} className="border-b border-gray-100">
            <td className="py-1 pr-4 text-gray-600 whitespace-nowrap">
              {entry.date
                ? new Date(entry.date + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
                : "—"}
            </td>
            <td className="py-1 text-black">{entry.description}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * Render a checklist section as a vertical list of items with checkbox visuals, strikethrough styling for completed items, and optional formatted due dates.
 *
 * Filters out checklist entries with empty text; if no entries remain, nothing is rendered.
 *
 * @param section - A checklist section object whose `value` is an array of checklist items. Each item may include `id`, `text`, `checked`, and an optional `deadline`.
 * @returns The checklist rendered as a `<ul>` element, or `null` when there are no non-empty items.
 */
function ChecklistSection({ section }: { section: GoalPlanSectionBase & { type: "checklist"; value: GoalPlanChecklistItem[] } }) {
  const items = section.value.filter((i) => i.text?.trim());
  if (items.length === 0) return null;
  return (
    <ul className="list-none m-0 p-0 space-y-1.5">
      {items.map((item) => (
        <li key={item.id} className="flex items-start gap-2 text-sm">
          <span
            className={`mt-0.5 flex-shrink-0 h-4 w-4 rounded border ${
              item.checked ? "bg-gray-800 border-gray-800" : "border-gray-400"
            } flex items-center justify-center`}
          >
            {item.checked && (
              <svg viewBox="0 0 10 8" className="h-2.5 w-2.5 text-white fill-white">
                <path d="M1 4l3 3 5-6" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </span>
          <span className={`text-black ${item.checked ? "line-through text-gray-400" : ""}`}>
            {item.text}
            {item.deadline && (
              <span className="ml-2 text-xs text-gray-500">
                Due {new Date(item.deadline + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })}
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Render a goal plan section with its label and the renderer matching the section's `type`.
 *
 * @param section - The section object whose `type` selects the renderer (`text`, `list`, `timeline`, or `checklist`). Its `label` is displayed as the section header.
 * @returns A JSX element containing the header and rendered section content, or `null` when the section has no displayable content.
 */
function Section({ section }: { section: GoalPlanSection }) {
  let content: React.ReactNode = null;
  switch (section.type) {
    case "text":
      content = <TextSection section={section} />;
      break;
    case "list":
      content = <ListSection section={section} />;
      break;
    case "timeline":
      content = <TimelineSection section={section} />;
      break;
    case "checklist":
      content = <ChecklistSection section={section} />;
      break;
  }
  if (!content) return null;
  return (
    <div className="space-y-2">
      <h3 className="text-xs font-bold uppercase tracking-wide text-gray-500">{section.label}</h3>
      {content}
    </div>
  );
}

/**
 * Render a server-side, print-ready page for a goal plan document identified by `docId`.
 *
 * Loads the document from cache/disk, computes milestone progress, and renders the document header,
 * non-checklist sections, a milestones table, checklist action items, and a footer with the last-updated date.
 *
 * @param searchParams - A promise that resolves to an object with an optional `docId` used to locate the document.
 * @returns A JSX element containing the formatted printable goal plan page. If `docId` is missing or the document is not found, returns a paragraph with an error message.
 */

export default async function GoalPlanPrintPage({
  searchParams,
}: {
  searchParams: Promise<{ docId?: string }>;
}) {
  const { docId } = await searchParams;

  if (!docId) {
    return <p className="p-8 text-red-600">Missing docId parameter.</p>;
  }

  const doc = getDocFromCacheWithDiskFallback(docId) as GoalPlanDoc | null;

  if (!doc || !doc.title) {
    return <p className="p-8 text-red-600">Document expired or not found.</p>;
  }

  const completedMilestones = doc.milestones.filter((m) => m.completed).length;
  const totalMilestones = doc.milestones.length;

  // Separate action items (checklist) from other sections for distinct rendering
  const checklistSections = doc.sections.filter((s) => s.type === "checklist");
  const otherSections = doc.sections.filter((s) => s.type !== "checklist");

  return (
    <div className="goal-plan-print p-8 text-sm text-black max-w-[210mm] mx-auto">
      {/* Header */}
      <header className="mb-8 border-b-2 border-gray-800 pb-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-black">{doc.title}</h1>
            <p className="text-xs text-gray-500 mt-0.5 capitalize">{doc.templateType.replace(/-/g, " ")}</p>
          </div>
          {totalMilestones > 0 && (
            <span className="flex-shrink-0 rounded-full border border-gray-400 px-3 py-1 text-xs font-semibold text-gray-700 whitespace-nowrap">
              {completedMilestones}/{totalMilestones} milestones
            </span>
          )}
        </div>
      </header>

      {/* Main sections */}
      {otherSections.length > 0 && (
        <div className="space-y-6 mb-8">
          {otherSections.map((section) => (
            <Section key={section.id} section={section} />
          ))}
        </div>
      )}

      {/* Milestones */}
      {doc.milestones.length > 0 && (
        <div className="mb-8">
          <h3 className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-3">Milestones</h3>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-gray-300">
                <th className="py-1 pr-4 text-left text-xs font-semibold text-gray-500 uppercase">Milestone</th>
                <th className="py-1 pr-4 text-left text-xs font-semibold text-gray-500 uppercase w-28">Due Date</th>
                <th className="py-1 text-left text-xs font-semibold text-gray-500 uppercase w-20">Status</th>
              </tr>
            </thead>
            <tbody>
              {doc.milestones.map((m) => (
                <tr key={m.id} className="border-b border-gray-100">
                  <td className={`py-1.5 pr-4 ${m.completed ? "line-through text-gray-400" : "text-black"}`}>
                    {m.title || "Untitled milestone"}
                  </td>
                  <td className="py-1.5 pr-4 text-gray-600 whitespace-nowrap">
                    {m.dueDate
                      ? new Date(m.dueDate + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
                      : "—"}
                  </td>
                  <td className="py-1.5">
                    <span className={`text-xs font-medium ${m.completed ? "text-green-700" : "text-gray-500"}`}>
                      {m.completed ? "Done" : "Pending"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Action items / checklists */}
      {checklistSections.map((section) => (
        <div key={section.id} className="mb-6">
          <h3 className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-3">{section.label}</h3>
          <ChecklistSection section={section as GoalPlanSectionBase & { type: "checklist"; value: GoalPlanChecklistItem[] }} />
        </div>
      ))}

      {/* Footer */}
      <footer className="mt-10 border-t border-gray-200 pt-3">
        <p className="text-xs text-gray-400">
          Last updated: {new Date(doc.lastUpdated).toLocaleDateString(undefined, { dateStyle: "long" })}
        </p>
      </footer>
    </div>
  );
}
