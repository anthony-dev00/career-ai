import React from "react";
import { render, screen, within } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { ModuleProgressList } from "@/components/curriculum/course-home/ModuleProgressList";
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

vi.mock("framer-motion", async (importOriginal) => {
  const actual = await importOriginal<typeof import("framer-motion")>();
  const passthrough = (props: React.HTMLAttributes<HTMLDivElement>) => (
    <div {...props} />
  );
  return {
    ...actual,
    motion: new Proxy({} as Record<string, typeof passthrough>, {
      get: () => passthrough,
    }),
    useReducedMotion: () => true,
  };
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

describe("ModuleProgressList", () => {
  it("renders one row-button per unit, in input order", () => {
    const units = [
      makeUnit({ id: "u1", name: "Alpha", order: 1 }),
      makeUnit({ id: "u2", name: "Beta", order: 2 }),
      makeUnit({ id: "u3", name: "Gamma", order: 3 }),
    ];
    render(<ModuleProgressList units={units} context={classCtx} />);

    const section = screen.getByLabelText("Modules");
    const buttons = within(section).getAllByRole("button");
    expect(buttons).toHaveLength(3);
    expect(buttons[0]).toHaveAccessibleName(/Alpha/);
    expect(buttons[1]).toHaveAccessibleName(/Beta/);
    expect(buttons[2]).toHaveAccessibleName(/Gamma/);
  });

  it("renders empty state when units array is empty", () => {
    render(<ModuleProgressList units={[]} context={classCtx} />);
    expect(screen.getByText("No modules yet")).toBeInTheDocument();
    expect(screen.getByText(/no units configured/i)).toBeInTheDocument();
  });
});
