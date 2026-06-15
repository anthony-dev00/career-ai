import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { CourseHomeHero } from "@/components/curriculum/course-home/CourseHomeHero";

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

const classCtx = {
  kind: "class" as const,
  classId: "c1",
  className: "Math 101",
  teacherName: "Ms. T",
};

const templateCtx = {
  kind: "template" as const,
  templateId: "t1",
  templateName: "Algebra Foundations",
};

describe("CourseHomeHero (redesigned)", () => {
  it("class context renders h1 title and 'Taught by' meta", () => {
    render(
      <CourseHomeHero
        context={classCtx}
        title="Math 101"
        subtitle="Core Math · Taught by Ms. T"
        totalCount={4}
        completedCount={1}
        progressPct={25}
        totalLessons={20}
      />,
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "Math 101" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Taught by Ms\. T/)).toBeInTheDocument();
    // "4 modules · 20 lessons" appears in both the meta row and the ring caption.
    expect(screen.getAllByText(/4 modules · 20 lessons/).length).toBeGreaterThan(0);
  });

  it("class context with units renders ProgressRing percent + caption", () => {
    render(
      <CourseHomeHero
        context={classCtx}
        title="Math 101"
        subtitle="sub"
        totalCount={4}
        completedCount={2}
        progressPct={50}
        totalLessons={16}
      />,
    );
    expect(screen.getByText("50%")).toBeInTheDocument();
    expect(screen.getByText(/2 of 4 modules · 16 lessons/)).toBeInTheDocument();
  });

  it("class context with zero units hides the progress ring", () => {
    render(
      <CourseHomeHero
        context={classCtx}
        title="Math 101"
        subtitle="sub"
        totalCount={0}
        completedCount={0}
        progressPct={0}
      />,
    );
    // No ring → no "0%" caption rendered.
    expect(screen.queryByText("0%")).not.toBeInTheDocument();
  });

  it("template context renders preview banner with template name", () => {
    render(
      <CourseHomeHero
        context={templateCtx}
        title="Algebra Foundations"
        subtitle="Grade 8 · Math"
        totalCount={3}
        completedCount={0}
        progressPct={0}
      />,
    );
    expect(
      screen.getByText(/Preview Mode — Algebra Foundations/),
    ).toBeInTheDocument();
    expect(screen.getByText(/read-only preview/i)).toBeInTheDocument();
    // Template context never shows the progress ring (class-only).
    expect(screen.queryByText(/of \d+ modules/)).not.toBeInTheDocument();
  });

  it("kicker shows program name and derived status", () => {
    render(
      <CourseHomeHero
        context={classCtx}
        title="Math 101"
        subtitle="sub"
        programName="Core Math"
        units={[
          {
            id: "u1",
            name: "Unit",
            description: null,
            order: 1,
            teksCode: null,
            toolType: null,
            weekCount: 1,
            lessonCount: 4,
            lockState: "unlocked",
          },
        ]}
        totalCount={1}
        completedCount={0}
        progressPct={0}
        totalLessons={4}
      />,
    );
    // Program name + " · " + derived status are inside one kicker container.
    expect(screen.getByText("Core Math")).toBeInTheDocument();
    expect(screen.getByText("In progress")).toBeInTheDocument();
  });

  it("renders next-action panel with Continue CTA when nextAction is 'continue'", () => {
    render(
      <CourseHomeHero
        context={classCtx}
        title="Math 101"
        subtitle="sub"
        totalCount={4}
        completedCount={1}
        progressPct={25}
        totalLessons={16}
        nextAction={{
          kind: "continue",
          unitId: "u-2",
          unitName: "Geometry",
          href: "/curriculum/classes/c1/units/u-2",
        }}
      />,
    );
    // Kicker text
    expect(
      screen.getByText("Pick up where you left off"),
    ).toBeInTheDocument();
    // Unit name as next-action title
    expect(screen.getByText("Geometry")).toBeInTheDocument();
    // CTA links to the unit
    const cta = screen.getByRole("link", { name: /Continue/ });
    expect(cta).toHaveAttribute("href", "/curriculum/classes/c1/units/u-2");
  });

  it("renders Catch up CTA when nextAction is 'catch-up'", () => {
    render(
      <CourseHomeHero
        context={classCtx}
        title="Math 101"
        subtitle="sub"
        totalCount={4}
        completedCount={1}
        progressPct={25}
        totalLessons={16}
        nextAction={{
          kind: "catch-up",
          unitId: "u-3",
          unitName: "Overdue Unit",
          href: "/curriculum/classes/c1/units/u-3",
        }}
      />,
    );
    // "Catch up" appears as both the kicker and the CTA label.
    expect(screen.getAllByText("Catch up").length).toBeGreaterThan(0);
    expect(screen.getByText("Overdue Unit")).toBeInTheDocument();
  });

  it("does NOT render next-action panel for template context even if passed", () => {
    render(
      <CourseHomeHero
        context={templateCtx}
        title="Algebra"
        subtitle="sub"
        totalCount={3}
        completedCount={0}
        progressPct={0}
        nextAction={{ kind: "preview-only" }}
      />,
    );
    expect(
      screen.queryByText("Pick up where you left off"),
    ).not.toBeInTheDocument();
  });
});
