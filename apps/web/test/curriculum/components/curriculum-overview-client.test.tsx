import React from "react"
import { render, screen, within } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import { CurriculumOverviewClient } from "@/components/curriculum/CurriculumOverviewClient"
import type {
  ClassCurriculumOverview,
  TemplateCurriculumOverview,
  CurriculumOverviewUnit,
  CurriculumOverviewContext,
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
  return Object.fromEntries(
    Object.keys(actual).map((key) => [key, nullIcon]),
  )
})

// ── Fixtures ──────────────────────────────────────────────────────────────────

function makeUnit(
  overrides: Partial<CurriculumOverviewUnit> = {},
): CurriculumOverviewUnit {
  return {
    id: "unit-1",
    name: "Introduction to Algebra",
    description: "Core algebraic concepts",
    order: 1,
    teksCode: null,
    toolType: null,
    weekCount: 3,
    lessonCount: 8,
    lockState: "unlocked",
    ...overrides,
  }
}

const classContext: CurriculumOverviewContext = {
  kind: "class",
  classId: "class-abc",
  className: "Math 101",
  teacherName: "Ms. Smith",
}

const templateContext: CurriculumOverviewContext = {
  kind: "template",
  templateId: "tmpl-xyz",
  templateName: "Algebra Foundations",
}

const classOverview: ClassCurriculumOverview = {
  classId: "class-abc",
  className: "Math 101",
  teacherName: "Ms. Smith",
  curriculumName: "Core Math",
  units: [makeUnit()],
}

const templateOverview: TemplateCurriculumOverview = {
  templateId: "tmpl-xyz",
  templateName: "Algebra Foundations",
  gradeLevel: "Grade 8",
  subject: "Mathematics",
  units: [makeUnit()],
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("CurriculumOverviewClient (redesigned class home)", () => {
  it("class context renders h1 title and 'Taught by' meta", () => {
    render(
      <CurriculumOverviewClient
        overview={classOverview}
        context={classContext}
      />,
    )

    expect(
      screen.getByRole("heading", { level: 1, name: "Math 101" }),
    ).toBeInTheDocument()
    expect(screen.getByText(/Taught by Ms\. Smith/)).toBeInTheDocument()
  })

  it("template context renders preview banner", () => {
    render(
      <CurriculumOverviewClient
        overview={templateOverview}
        context={templateContext}
      />,
    )

    expect(
      screen.getByText(/Preview Mode — Algebra Foundations/),
    ).toBeInTheDocument()
    expect(screen.getByText(/read-only preview/i)).toBeInTheDocument()
  })

  it("shows locked unit with Locked chip and aria-disabled row button", () => {
    const overview: ClassCurriculumOverview = {
      ...classOverview,
      units: [makeUnit({ lockState: "locked", name: "Locked Unit" })],
    }

    render(
      <CurriculumOverviewClient overview={overview} context={classContext} />,
    )

    expect(screen.getByText("Locked")).toBeInTheDocument()
    const button = screen.getByRole("button", { name: /Locked Unit/ })
    expect(button).toHaveAttribute("aria-disabled", "true")
  })

  it("shows completed unit with 'Done' chip; expanded link points to unit", () => {
    const overview: ClassCurriculumOverview = {
      ...classOverview,
      units: [makeUnit({ lockState: "completed", name: "Completed Unit" })],
    }

    render(
      <CurriculumOverviewClient overview={overview} context={classContext} />,
    )

    expect(screen.getByText("Done")).toBeInTheDocument()
    const button = screen.getByRole("button", { name: /Completed Unit/i })
    expect(button).toBeInTheDocument()
  })

  it("shows unlocked unit with 'In progress' chip and hero next-action CTA", () => {
    const overview: ClassCurriculumOverview = {
      ...classOverview,
      units: [makeUnit({ lockState: "unlocked", name: "Active Unit" })],
    }

    render(
      <CurriculumOverviewClient overview={overview} context={classContext} />,
    )

    // "In progress" appears in both the hero kicker status and the row chip.
    expect(screen.getAllByText("In progress").length).toBeGreaterThan(0)
    // Hero next-action panel CTA — "Continue" link present.
    expect(screen.getByText(/Pick up where you left off/)).toBeInTheDocument()
    const cta = screen.getByRole("link", { name: /Continue/ })
    expect(cta).toHaveAttribute(
      "href",
      "/curriculum/classes/class-abc/units/unit-1",
    )
    // Row button labeled with unit name.
    const rowButton = screen.getByRole("button", { name: /Active Unit/i })
    expect(rowButton).toBeInTheDocument()
    // First-unlocked unit defaults to expanded; "Open N lessons" link present.
    const openLink = screen.getByRole("link", { name: /Open \d+ lessons?/ })
    expect(openLink).toHaveAttribute(
      "href",
      "/curriculum/classes/class-abc/units/unit-1",
    )
  })

  it("shows lesson progress pips for class context when lessonsCompleted is set", () => {
    const overview: ClassCurriculumOverview = {
      ...classOverview,
      units: [makeUnit({ lessonsCompleted: 3, lessonCount: 8 })],
    }

    render(
      <CurriculumOverviewClient overview={overview} context={classContext} />,
    )

    const modulesSection = screen.getByLabelText("Modules")
    expect(within(modulesSection).getByText("3/8")).toBeInTheDocument()
  })

  it("shows empty state when units array is empty", () => {
    const overview: ClassCurriculumOverview = { ...classOverview, units: [] }

    render(
      <CurriculumOverviewClient overview={overview} context={classContext} />,
    )

    expect(screen.getByText("No modules yet")).toBeInTheDocument()
    expect(screen.getByText(/no units configured/i)).toBeInTheDocument()
  })

  it("shows unit name and lesson count in row meta", () => {
    const overview: ClassCurriculumOverview = {
      ...classOverview,
      units: [
        makeUnit({ name: "Geometry Basics", weekCount: 4, lessonCount: 10 }),
      ],
    }

    render(
      <CurriculumOverviewClient overview={overview} context={classContext} />,
    )

    // "Geometry Basics" appears in both hero next-action title and row body.
    expect(screen.getAllByText("Geometry Basics").length).toBeGreaterThan(0)
    // Row meta is "{lessonCount} lessons" (week count moved to hero summary).
    const rowButton = screen.getByRole("button", { name: /Geometry Basics/ })
    expect(within(rowButton).getByText(/10 lessons/)).toBeInTheDocument()
  })

  it("renders the bento info section for class context with Up next / Streak / Teacher / Tools", () => {
    const overview: ClassCurriculumOverview = {
      ...classOverview,
      units: [
        makeUnit({
          earliestIncompleteDueDate: "2099-12-31T23:59:00.000Z",
        }),
      ],
    }

    render(
      <CurriculumOverviewClient overview={overview} context={classContext} />,
    )

    expect(screen.getByLabelText("Class info")).toBeInTheDocument()
    expect(screen.getByText("Up next")).toBeInTheDocument()
    expect(screen.getByText("Streak")).toBeInTheDocument()
    expect(screen.getByText("Tools")).toBeInTheDocument()
    expect(screen.getByText("Your teacher")).toBeInTheDocument()
    // Teacher name surfaces in the bento.
    expect(screen.getAllByText(/Ms\. Smith/).length).toBeGreaterThan(0)
  })

  it("renders announcementsSlot when provided", () => {
    render(
      <CurriculumOverviewClient
        overview={classOverview}
        context={classContext}
        announcementsSlot={<div data-testid="announcements">Announcements here</div>}
      />,
    )
    expect(screen.getByTestId("announcements")).toHaveTextContent(
      "Announcements here",
    )
  })

  it("template context does NOT render the bento info section", () => {
    render(
      <CurriculumOverviewClient
        overview={templateOverview}
        context={templateContext}
      />,
    )

    expect(screen.queryByLabelText("Class info")).not.toBeInTheDocument()
    // Template never gets the hero next-action panel.
    expect(
      screen.queryByText(/Pick up where you left off/),
    ).not.toBeInTheDocument()
  })

  it("class context with zero units renders empty state and no next-action panel", () => {
    const overview: ClassCurriculumOverview = { ...classOverview, units: [] }
    render(
      <CurriculumOverviewClient overview={overview} context={classContext} />,
    )

    expect(screen.getByText("No modules yet")).toBeInTheDocument()
    expect(
      screen.queryByText(/Pick up where you left off/),
    ).not.toBeInTheDocument()
  })

  it("hero shows progress ring with percent and 'X of Y modules' caption", () => {
    const overview: ClassCurriculumOverview = {
      ...classOverview,
      units: [
        makeUnit({ id: "u1", order: 1, lockState: "completed" }),
        makeUnit({ id: "u2", order: 2, lockState: "completed" }),
        makeUnit({ id: "u3", order: 3, lockState: "unlocked" }),
        makeUnit({ id: "u4", order: 4, lockState: "locked" }),
      ],
    }

    render(
      <CurriculumOverviewClient overview={overview} context={classContext} />,
    )

    // 2 of 4 = 50%
    expect(screen.getByText("50%")).toBeInTheDocument()
    expect(screen.getByText(/2 of 4 modules/)).toBeInTheDocument()
  })
})
