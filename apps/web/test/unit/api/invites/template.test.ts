import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/server", () => ({
  getServerSession: vi.fn(),
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: (_err: unknown, opts: { fallbackMessage: string }) =>
    new Response(JSON.stringify({ error: opts.fallbackMessage }), {
      status: 500,
      headers: { "content-type": "application/json" },
    }),
}));

const { GET } = await import("@/app/api/invites/template/route");
const { getServerSession } = await import("@/lib/auth/server");
const getSessionMock = getServerSession as unknown as ReturnType<typeof vi.fn>;

function makeRequest(qs: string): Request {
  return new Request(`http://localhost/api/invites/template${qs}`, {
    method: "GET",
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  getSessionMock.mockResolvedValue({ user: { id: "u_1" } });
});

describe("GET /api/invites/template", () => {
  it("returns 401 when there is no session", async () => {
    getSessionMock.mockResolvedValueOnce(null);
    const res = await GET(makeRequest("?role=STUDENT&format=csv"));
    expect(res.status).toBe(401);
  });

  it("rejects invalid role values", async () => {
    const res = await GET(makeRequest("?role=GHOST"));
    expect(res.status).toBe(400);
  });

  it("returns CSV with header + sample row for STUDENT", async () => {
    const res = await GET(makeRequest("?role=STUDENT&format=csv"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/text\/csv/);
    expect(res.headers.get("content-disposition")).toMatch(
      /thorneai-invite-student\.csv/,
    );
    const body = await res.text();
    const lines = body.trim().split(/\r?\n/);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/email/i);
    expect(lines[0]).toMatch(/IDD/);
    expect(lines[1]).toMatch(/student@example\.com/);
  });

  it("omits the IDD column for TEACHER reference", async () => {
    const res = await GET(makeRequest("?role=TEACHER&format=csv"));
    const body = await res.text();
    expect(body.split(/\r?\n/)[0]).not.toMatch(/IDD/);
  });

  it("returns an XLSX workbook (binary, correct mime + filename)", async () => {
    const res = await GET(makeRequest("?role=STUDENT&format=xlsx"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/spreadsheetml\.sheet/);
    expect(res.headers.get("content-disposition")).toMatch(/\.xlsx/);
    const buf = Buffer.from(await res.arrayBuffer());
    // .xlsx is a zip archive — magic bytes "PK\x03\x04" must be at offset 0.
    expect(buf.slice(0, 2).toString("utf8")).toBe("PK");
  });
});
