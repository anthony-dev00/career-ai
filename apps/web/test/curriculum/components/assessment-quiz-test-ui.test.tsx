import React, { type ReactElement } from "react"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { CurriculumInstUIProvider } from "@/components/curriculum/CurriculumInstUIProvider"
import { QuizBrowseClient } from "@/components/curriculum/quiz/QuizBrowseClient"
import { QuizTakingClient } from "@/components/curriculum/quiz/QuizTakingClient"
import { TestClient } from "@/components/curriculum/test/TestClient"
import type {
  CurriculumQuestionDetail,
  QuizDetail,
  TestDetail,
} from "@/lib/curriculum/types"

globalThis.React = React

// Quiz/test surfaces use @instructure/ui primitives migrated in THO-354.
// Those components rely on the InstUI settings provider for theme +
// pointer-events; without it user-event interactions fail. The runtime
// route wraps the tree in CurriculumInstUIProvider, so tests do the same.
function renderWithInstUI(ui: ReactElement) {
  return render(<CurriculumInstUIProvider>{ui}</CurriculumInstUIProvider>)
}

const mockPush = vi.fn()
const mockReplace = vi.fn()
const mockBack = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    back: mockBack,
  }),
}))

vi.mock("sonner", () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}))

vi.mock("@/components/curriculum/question-editor", () => ({
  QuestionEditor: () => <div data-testid="question-editor" />,
}))

function makeQuiz(overrides: Partial<QuizDetail> = {}): QuizDetail {
  return {
    id: "quiz-1",
    title: "Career Vocabulary Quiz",
    bestScore: null,
    questions: [
      {
        id: "q1",
        order: 1,
        questionText: "Which term means a list of work history?",
        teksCode: "TEKS.1",
        options: [
          { id: "q1-a", text: "Resume" },
          { id: "q1-b", text: "Invoice" },
        ],
      },
      {
        id: "q2",
        order: 2,
        questionText: "Which action prepares you for an interview?",
        teksCode: null,
        options: [
          { id: "q2-a", text: "Research the employer" },
          { id: "q2-b", text: "Skip practice" },
        ],
      },
    ],
    ...overrides,
  }
}

function makeTeacherQuestion(
  overrides: Partial<CurriculumQuestionDetail> = {},
): CurriculumQuestionDetail {
  return {
    id: "q1",
    order: 1,
    questionText: "Which document summarizes work history?",
    explanation: "A resume summarizes experience.",
    teksCode: "TEKS.1",
    options: [
      { id: "q1-a", text: "Resume", isCorrect: true },
      { id: "q1-b", text: "Receipt", isCorrect: false },
    ],
    ...overrides,
  }
}

function makeTest(overrides: Partial<TestDetail> = {}): TestDetail {
  return {
    id: "test-1",
    title: "Unit 1 Test",
    questionCount: 2,
    passingScore: 70,
    maxAttempts: 3,
    attemptsTaken: 0,
    bestScore: null,
    hasPassed: false,
    questions: makeQuiz().questions,
    ...overrides,
  }
}

afterEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
})

// `pointerEventsCheck: 0` is required for these tests: Instructure UI's
// Button (emotion CSS-in-JS) renders with `pointer-events: none` under jsdom
// because emotion's cursor handling doesn't fully apply in the test
// environment. The `renderWithInstUI` wrapper provides the correct context
// but cannot fix the jsdom CSS gap. Removing this override regresses all 4
// assessment quiz/test interaction tests with "Unable to perform pointer
// interaction" errors. Do not strip without first re-verifying tests pass.
describe("assessment quiz and test UI", () => {
  it("submits quiz answers from the redesigned taking flow", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 })
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          score: 2,
          total: 2,
          percentage: 100,
          results: [
            {
              questionId: "q1",
              selectedOptionId: "q1-a",
              correctOptionId: "q1-a",
              isCorrect: true,
              explanation: "A resume summarizes experience.",
            },
            {
              questionId: "q2",
              selectedOptionId: "q2-a",
              correctOptionId: "q2-a",
              isCorrect: true,
              explanation: "Research makes answers more specific.",
            },
          ],
        },
      }),
    })
    globalThis.fetch = fetchMock as unknown as typeof fetch

    renderWithInstUI(
      <QuizTakingClient
        quiz={makeQuiz()}
        classId="class-1"
        unitTitle="Unit 1"
        weekTitle="Week 1"
        unitId="unit-1"
        weekId="week-1"
      />,
    )

    expect(screen.getByRole("heading", { name: "Career Vocabulary Quiz" })).toBeInTheDocument()

    await user.click(screen.getByRole("radio", { name: /Resume/i }))
    await user.click(screen.getByRole("button", { name: /Next/i }))
    await user.click(screen.getByRole("radio", { name: /Research the employer/i }))
    await user.click(screen.getAllByRole("button", { name: /Submit Quiz/i })[0])

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/curriculum/classes/class-1/quizzes/quiz-1/submit",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({
            answers: [
              { questionId: "q1", selectedOptionId: "q1-a" },
              { questionId: "q2", selectedOptionId: "q2-a" },
            ],
          }),
        }),
      )
    })
    expect(await screen.findByText("100%")).toBeInTheDocument()
    expect(screen.getByText("A resume summarizes experience.")).toBeInTheDocument()
  })

  it("keeps staff quiz preview readonly", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 })
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock as unknown as typeof fetch

    renderWithInstUI(
      <QuizTakingClient
        quiz={makeQuiz()}
        classId="class-1"
        unitTitle="Unit 1"
        weekTitle="Week 1"
        readonly
      />,
    )

    expect(screen.getByText("Student preview")).toBeInTheDocument()
    await user.click(screen.getByRole("radio", { name: /Resume/i }))
    await user.click(screen.getByRole("button", { name: /Next/i }))
    await user.click(screen.getByRole("radio", { name: /Research the employer/i }))

    expect(screen.getByRole("button", { name: /Preview Only/i })).toBeDisabled()
    await user.click(screen.getByRole("button", { name: /Exit Preview/i }))

    expect(fetchMock).not.toHaveBeenCalled()
    expect(mockReplace).toHaveBeenCalled()
  })

  it("renders staff quiz browse actions on the shared canvas", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 })

    renderWithInstUI(
      <QuizBrowseClient
        classId="class-1"
        unitTitle="Unit 1"
        weekTitle="Week 1"
        quiz={{
          id: "quiz-1",
          title: "Teacher Quiz",
          questions: [makeTeacherQuestion()],
        }}
      />,
    )

    expect(screen.getByText("Staff quiz builder")).toBeInTheDocument()
    expect(screen.getByText("Which document summarizes work history?")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: /View As Student/i }))

    expect(mockPush).toHaveBeenCalledWith(expect.stringContaining("viewAs=student"))
  })

  it("submits test answers from the redesigned test flow", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 })
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          score: 2,
          total: 2,
          percentage: 100,
          passed: true,
          attemptNumber: 1,
          attemptsRemaining: 2,
          results: [
            {
              questionId: "q1",
              selectedOptionId: "q1-a",
              correctOptionId: "q1-a",
              isCorrect: true,
              explanation: "A resume summarizes experience.",
            },
            {
              questionId: "q2",
              selectedOptionId: "q2-a",
              correctOptionId: "q2-a",
              isCorrect: true,
              explanation: "Research makes answers more specific.",
            },
          ],
        },
      }),
    })
    globalThis.fetch = fetchMock as unknown as typeof fetch

    renderWithInstUI(<TestClient classId="class-1" test={makeTest()} />)

    await user.click(screen.getByRole("button", { name: /Start Test/i }))
    await user.click(screen.getByRole("radio", { name: /Resume/i }))
    await user.click(screen.getByRole("button", { name: /Next/i }))
    await user.click(screen.getByRole("radio", { name: /Research the employer/i }))
    await user.click(screen.getAllByRole("button", { name: /Submit Test/i })[0])

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/curriculum/classes/class-1/tests/test-1/submit",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({
            answers: [
              { questionId: "q1", selectedOptionId: "q1-a" },
              { questionId: "q2", selectedOptionId: "q2-a" },
            ],
          }),
        }),
      )
    })
    expect(await screen.findByText("Passed")).toBeInTheDocument()
    expect(screen.getByText("The next unit is now unlocked.")).toBeInTheDocument()
  })
})
