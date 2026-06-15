import type { GoalPlanSection } from "@thorneai/types/curriculum";

export function SectionPlaceholder({ section }: { section: GoalPlanSection }) {
  switch (section.type) {
    case "text": {
      if (section.value) {
        return (
          <p className="rounded-md border border-border bg-muted/30 px-3 py-2 text-sm text-foreground">
            {section.value}
          </p>
        );
      }
      return (
        <div className="rounded-md border border-dashed border-border bg-muted/20 px-3 py-2">
          <p className="text-xs text-muted-foreground italic">Write your response here…</p>
        </div>
      );
    }
    case "list": {
      if (section.value.length > 0) {
        return (
          <ul className="space-y-1">
            {section.value.map((item) => (
              <li
                key={item.id}
                className="flex items-start gap-2 rounded-md border border-border bg-muted/30 px-3 py-1.5 text-sm text-foreground"
              >
                <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-muted-foreground" />
                {item.text}
              </li>
            ))}
          </ul>
        );
      }
      return (
        <div className="rounded-md border border-dashed border-border bg-muted/20 px-3 py-2">
          <p className="text-xs text-muted-foreground italic">Add items to this list…</p>
        </div>
      );
    }
    case "timeline": {
      if (section.value.length > 0) {
        return (
          <ol className="space-y-1.5">
            {section.value.map((entry, i) => (
              <li key={entry.id} className="flex gap-3 text-sm">
                <span className="shrink-0 font-mono text-xs text-muted-foreground w-5 pt-0.5">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div>
                  {entry.date && (
                    <p className="text-xs font-medium text-muted-foreground">{entry.date}</p>
                  )}
                  <p className="text-foreground">{entry.description}</p>
                </div>
              </li>
            ))}
          </ol>
        );
      }
      return (
        <div className="rounded-md border border-dashed border-border bg-muted/20 px-3 py-2">
          <p className="text-xs text-muted-foreground italic">Add timeline entries…</p>
        </div>
      );
    }
    case "checklist": {
      if (section.value.length > 0) {
        return (
          <ul className="space-y-1">
            {section.value.map((item) => (
              <li
                key={item.id}
                className="flex items-center gap-2 rounded-md border border-border bg-muted/30 px-3 py-1.5 text-sm"
              >
                <span
                  aria-hidden="true"
                  className={`h-4 w-4 shrink-0 rounded border ${item.checked ? "border-primary bg-primary" : "border-muted-foreground/40"}`}
                />
                <span className={item.checked ? "line-through text-muted-foreground" : "text-foreground"}>
                  <span className="sr-only">
                    {item.checked ? "Completed: " : "Not completed: "}
                  </span>
                  {item.text}
                </span>
              </li>
            ))}
          </ul>
        );
      }
      return (
        <div className="rounded-md border border-dashed border-border bg-muted/20 px-3 py-2">
          <p className="text-xs text-muted-foreground italic">Add action items…</p>
        </div>
      );
    }
  }
}
