import React from "react"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { http, HttpResponse } from "msw"
import { server } from "../../mocks/server"
import { JoinClassClient } from "@/components/curriculum/join-class-client"

globalThis.React = React

const mockPush = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}))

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

vi.mock("lucide-react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("lucide-react")>()
  const nullIcon = () => null
  return Object.fromEntries(
    Object.keys(actual).map((key) => [key, nullIcon]),
  )
})

beforeEach(() => {
  vi.clearAllMocks()
})

describe("JoinClassClient", () => {
  it("renders the join form initially with empty input and no preview or error", () => {
    render(<JoinClassClient initialCode="" />)

    const input = screen.getByRole("textbox", { name: /join code/i })
    expect(input).toBeInTheDocument()
    expect(input).toHaveValue("")

    expect(screen.queryByText(/career readiness 101/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/class not found/i)).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /join class/i })).not.toBeInTheDocument()
  })

  it("auto-looks up class and shows preview when initialCode is 6 chars", async () => {
    render(<JoinClassClient initialCode="ABC123" />)

    await waitFor(() => {
      expect(screen.getByText("Career Readiness 101")).toBeInTheDocument()
    })

    expect(screen.getByText("Ms. Johnson")).toBeInTheDocument()
    expect(screen.getByText(/18 students/i)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /join class/i })).toBeInTheDocument()
  })

  it("shows class preview after typing a valid 6-char code", async () => {
    const user = userEvent.setup()
    render(<JoinClassClient initialCode="" />)

    const input = screen.getByRole("textbox", { name: /join code/i })
    await user.type(input, "ABC123")

    await waitFor(() => {
      expect(screen.getByText("Career Readiness 101")).toBeInTheDocument()
    })

    expect(screen.getByText("Ms. Johnson")).toBeInTheDocument()
    expect(screen.getByText(/18 students/i)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /join class/i })).toBeInTheDocument()
  })

  it("shows error text when the code is not found", async () => {
    server.use(
      http.get("/api/curriculum/join", () =>
        HttpResponse.json({ error: "Class not found" }, { status: 404 }),
      ),
    )

    const user = userEvent.setup()
    render(<JoinClassClient initialCode="" />)

    const input = screen.getByRole("textbox", { name: /join code/i })
    await user.type(input, "XXXXXX")

    await waitFor(() => {
      expect(screen.getByText(/class not found/i)).toBeInTheDocument()
    })

    expect(screen.queryByRole("button", { name: /join class/i })).not.toBeInTheDocument()
  })

  it("submits join and shows success message after clicking Join Class", async () => {
    const user = userEvent.setup()
    render(<JoinClassClient initialCode="ABC123" />)

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /join class/i })).toBeInTheDocument()
    })

    await user.click(screen.getByRole("button", { name: /join class/i }))

    await waitFor(() => {
      expect(screen.getByText(/successfully joined/i)).toBeInTheDocument()
    })
  })

  it("shows error when the join POST request fails", async () => {
    server.use(
      http.post("/api/curriculum/join", () =>
        HttpResponse.json({ error: "Failed to join class" }, { status: 400 }),
      ),
    )

    const user = userEvent.setup()
    render(<JoinClassClient initialCode="ABC123" />)

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /join class/i })).toBeInTheDocument()
    })

    await user.click(screen.getByRole("button", { name: /join class/i }))

    await waitFor(() => {
      expect(screen.getByText(/failed to join class/i)).toBeInTheDocument()
    })

    // Preview and join button should still be gone after error; error is shown instead
    expect(screen.queryByText(/successfully joined/i)).not.toBeInTheDocument()
  })
})
