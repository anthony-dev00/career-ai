import { http, HttpResponse } from "msw"

export const curriculumHandlers = [
  http.get("/api/curriculum/join", ({ request }) => {
    const url = new URL(request.url)
    const code = url.searchParams.get("code")

    if (code === "ABC123") {
      return HttpResponse.json({
        data: {
          classId: "cls-1",
          className: "Career Readiness 101",
          teacherName: "Ms. Johnson",
          description: "An introduction to career readiness skills.",
          studentCount: 18,
          curriculumName: "Core Curriculum",
        },
      })
    }

    return HttpResponse.json({ error: "Class not found" }, { status: 404 })
  }),

  http.post("/api/curriculum/join", async ({ request }) => {
    const body = await request.json() as { code?: string }

    if (body.code === "ABC123") {
      return HttpResponse.json({ data: { classId: "cls-1" } })
    }

    return HttpResponse.json({ error: "Failed to join class" }, { status: 400 })
  }),
]
