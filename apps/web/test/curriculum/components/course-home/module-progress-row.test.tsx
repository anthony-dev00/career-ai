import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { ModuleProgressRow } from "@/components/curriculum/course-home/ModuleProgressRow";
import type {
  CurriculumOverviewContext,
  CurriculumOverviewUnit,
} from "@/lib/curriculum/types";

globalThis.React = React;

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("lucide-react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("lucide-react")>();
  const nullIcon = () => null;
  return Object.fromEntries(Object.keys(actual).map((k) => [k, nullIcon]));
});

function makeUnit(
  overrides: Partial<CurriculumOverviewUnit> = {},
): CurriculumOverviewUnit {
  return {
    id: "u1",
    name: "Unit",
    description: null,
    order: 1,
    teksCode: null,
    toolType: null,
    weekCount: 2,
    lessonCount: 4,
    lockState: "unlocked",
    ...overrides,
  };
}

const classCtx: CurriculumOverviewContext = {
  kind: "class",
  classId: "c1",
  className: "Class",
  teacherName: "Ms. T",
};

const templateCtx: CurriculumOverviewContext = {
  kind: "template",
  templateId: "t1",
  templateName: "Tmpl",
};

describe("ModuleProgressRow (redesigned, accordion)", () => {
  it("locked unit: shows Locked chip, button is aria-disabled, accordion stays closed on click", () => {
    render(
      <ModuleProgressRow
        unit={makeUnit({ lockState: "locked", name: "Locked Module" })}
        context={classCtx}
        index={0}
        isLast={true}
      />,
    );
    expect(screen.getByText("Locked")).toBeInTheDocument();
    const button = screen.getByRole("button", { name: /Locked Module/ });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(button);
    // Still closed after click — locked accordions don't open.
    expect(button).toHaveAttribute("aria-expanded", "false");
  });

  it("unlocked class unit: clicking the button expands accordion to reveal Open link to unit", () => {
    render(
      <ModuleProgressRow
        unit={makeUnit({ lockState: "unlocked", name: "Active Module" })}
        context={classCtx}
        index={2}
        isLast={false}
      />,
    );
    expect(screen.getByText("In progress")).toBeInTheDocument();
    const button = screen.getByRole("button", { name: /Active Module/ });
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    const openLink = screen.getByRole("link", { name: /Open 4 lessons/ });
    expect(openLink).toHaveAttribute(
      "href",
      "/curriculum/classes/c1/units/u1",
    );
  });

  it("completed unit: shows 'Done' chip, expanded link points to unit", () => {
    render(
      <ModuleProgressRow
        unit={makeUnit({ lockState: "completed", name: "Done Module" })}
        context={classCtx}
        index={1}
        isLast={false}
        defaultOpen={true}
      />,
    );
    expect(screen.getByText("Done")).toBeInTheDocument();
    const openLink = screen.getByRole("link", { name: /Open 4 lessons/ });
    expect(openLink).toHaveAttribute(
      "href",
      "/curriculum/classes/c1/units/u1",
    );
  });

  it("unlocked class unit with hasOverdueIncomplete: shows Overdue chip", () => {
    render(
      <ModuleProgressRow
        unit={makeUnit({ lockState: "unlocked", hasOverdueIncomplete: true })}
        context={classCtx}
        index={0}
        isLast={true}
      />,
    );
    expect(screen.getByText("Overdue")).toBeInTheDocument();
  });

  it("unlocked class unit with earliestIncompleteDueDate (no overdue): shows 'Due {date}' meta", () => {
    render(
      <ModuleProgressRow
        unit={makeUnit({
          lockState: "unlocked",
          earliestIncompleteDueDate: "2026-06-15T00:00:00.000Z",
        })}
        context={classCtx}
        index={0}
        isLast={true}
      />,
    );
    expect(screen.getByText(/Due /)).toBeInTheDocument();
  });

  it("progress pips render for class context when lessonsCompleted is defined", () => {
    render(
      <ModuleProgressRow
        unit={makeUnit({
          lockState: "unlocked",
          lessonsCompleted: 2,
          lessonCount: 4,
        })}
        context={classCtx}
        index={0}
        isLast={true}
      />,
    );
    expect(screen.getByText("2/4")).toBeInTheDocument();
  });

  it("template context: hides progress pips", () => {
    render(
      <ModuleProgressRow
        unit={makeUnit({ lockState: "unlocked" })}
        context={templateCtx}
        index={0}
        isLast={true}
      />,
    );
    expect(screen.queryByText(/^\d+\/\d+$/)).not.toBeInTheDocument();
    expect(screen.queryByText("Overdue")).not.toBeInTheDocument();
  });

  it("row button has accessible name including module index and unit name", () => {
    render(
      <ModuleProgressRow
        unit={makeUnit({ name: "Algebra Basics" })}
        context={classCtx}
        index={4}
        isLast={true}
      />,
    );
    const button = screen.getByRole("button", {
      name: /Module 5: Algebra Basics/,
    });
    expect(button).toBeInTheDocument();
  });

  it("displays 'Week NN' label on the index pill", () => {
    render(
      <ModuleProgressRow
        unit={makeUnit({ name: "Unit Three" })}
        context={classCtx}
        index={2}
        isLast={false}
      />,
    );
    // Index pill shows stacked "Week" + "03"
    expect(screen.getByText("Week")).toBeInTheDocument();
    expect(screen.getByText("03")).toBeInTheDocument();
  });
});
