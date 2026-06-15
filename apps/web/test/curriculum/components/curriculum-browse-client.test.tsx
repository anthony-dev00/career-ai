import React from "react"
import { render, screen } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import { CurriculumBrowseClient } from "@/components/curriculum/CurriculumBrowseClient"
import type {
  MyClassSummary,
  CurriculumTemplateSummary,
} from "@/lib/curriculum/types"

globalThis.React = React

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
}))

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))

vi.mock("lucide-react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("lucide-react")>()
  const nullIcon = () => null
  return Object.fromEntries(Object.keys(actual).map((k) => [k, nullIcon]))
})

// ── Fixtures ──────────────────────────────────────────────────────────────────

function makeClass(overrides: Partial<MyClassSummary> = {}): MyClassSummary {
  return {
    classId: "class-1",
    className: "Career Readiness 101",
    teacherName: "Ms. Johnson",
    curriculumTitle: "Core Curriculum",
    totalLessons: 20,
    completedLessons: null,
    progressPercent: null,
    ...overrides,
  }
}

const noTemplates: CurriculumTemplateSummary[] = []

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("CurriculumBrowseClient", () => {
  it("student view shows enrolled class", () => {
    render(
      <CurriculumBrowseClient
        myClasses={[makeClass()]}
        templates={noTemplates}
        role="STUDENT"
      />,
    )

    expect(screen.getByText("Career Readiness 101")).toBeInTheDocument()
    expect(screen.getByText(/Ms\. Johnson/)).toBeInTheDocument()
  })

  it("student Continue action links to the class page", () => {
    render(
      <CurriculumBrowseClient
        myClasses={[makeClass({ classId: "class-1" })]}
        templates={noTemplates}
        role="STUDENT"
      />,
    )

    // Continue is now a <Link> (role="link"), not a <Button>.
    expect(screen.getByRole("link", { name: /Continue/i })).toHaveAttribute(
      "href",
      "/curriculum/classes/class-1",
    )
  })

  it("teacher view shows New Class button", () => {
    render(
      <CurriculumBrowseClient
        myClasses={[]}
        templates={noTemplates}
        role="TEACHER"
      />,
    )

    expect(
      screen.getByRole("button", { name: /New Class/i }),
    ).toBeInTheDocument()
  })

  it("org admin can also see New Class button", () => {
    render(
      <CurriculumBrowseClient
        myClasses={[]}
        templates={noTemplates}
        role="ORG_ADMIN"
      />,
    )

    expect(
      screen.getByRole("button", { name: /New Class/i }),
    ).toBeInTheDocument()
  })

  it("shows correct class count badge", () => {
    const classes = [
      makeClass({ classId: "c1", className: "Class A" }),
      makeClass({ classId: "c2", className: "Class B" }),
      makeClass({ classId: "c3", className: "Class C" }),
    ]

    render(
      <CurriculumBrowseClient
        myClasses={classes}
        templates={noTemplates}
        role="TEACHER"
      />,
    )

    // Count badge renders the raw number adjacent to the section heading.
    expect(screen.getByText("3")).toBeInTheDocument()
  })

  it("shows empty state for student with no classes", () => {
    render(
      <CurriculumBrowseClient
        myClasses={[]}
        templates={noTemplates}
        role="STUDENT"
      />,
    )

    expect(screen.getByText("No classes yet")).toBeInTheDocument()
    expect(
      screen.getByText(/haven't been enrolled in any classes/i),
    ).toBeInTheDocument()
  })

  // Additional coverage added for PR2 rewrite

  it("teacher view shows View and Manage links per class card", () => {
    render(
      <CurriculumBrowseClient
        myClasses={[makeClass({ classId: "class-99" })]}
        templates={noTemplates}
        role="TEACHER"
      />,
    )

    const view = screen.getByRole("link", { name: /View/i })
    const manage = screen.getByRole("link", { name: /Manage/i })
    expect(view).toHaveAttribute("href", "/curriculum/classes/class-99")
    expect(manage).toHaveAttribute(
      "href",
      "/curriculum/manage/classes/class-99",
    )
  })

  it("student with progress renders progress percent pill", () => {
    render(
      <CurriculumBrowseClient
        myClasses={[
          makeClass({ progressPercent: 42, completedLessons: 8 }),
        ]}
        templates={noTemplates}
        role="STUDENT"
      />,
    )

    expect(screen.getByText("42%")).toBeInTheDocument()
    expect(screen.getByText("8 / 20 lessons")).toBeInTheDocument()
  })

  it("student with 100% progress renders Complete pill", () => {
    render(
      <CurriculumBrowseClient
        myClasses={[
          makeClass({
            progressPercent: 100,
            completedLessons: 20,
          }),
        ]}
        templates={noTemplates}
        role="STUDENT"
      />,
    )

    expect(screen.getByText("Complete")).toBeInTheDocument()
  })

  it("student with overdue shows Overdue pill", () => {
    render(
      <CurriculumBrowseClient
        myClasses={[
          makeClass({ hasOverdueIncomplete: true, progressPercent: 30 }),
        ]}
        templates={noTemplates}
        role="STUDENT"
      />,
    )

    expect(screen.getByText("Overdue")).toBeInTheDocument()
  })
})
