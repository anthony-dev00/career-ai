import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    notification: {
      count: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
  };
  return { prisma };
});

vi.mock("@/lib/notifications/service", () => ({
  runScheduledNotificationSync: vi.fn(),
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn(() => new Response(JSON.stringify({ error: "error" }), { status: 500 })),
}));

import { GET } from "@/app/api/notifications/route";
import { PATCH as PATCH_READ } from "@/app/api/notifications/[id]/read/route";
import { POST as POST_READ_ALL } from "@/app/api/notifications/read-all/route";

async function getAuthMock() {
  const mod = await import("@/utils/auth");
  return mod.getUser as ReturnType<typeof vi.fn>;
}

async function getPrismaMock() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    notification: {
      count: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
    };
  };
}

describe("GET /api/notifications", () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    const getUser = await getAuthMock();
    getUser.mockResolvedValue({ userId: "user-1" });
  });

  afterEach(() => vi.resetAllMocks());

  it("returns 401 when unauthenticated", async () => {
    const getUser = await getAuthMock();
    getUser.mockResolvedValue({ userId: null });

    const req = new Request("http://localhost/api/notifications") as never;
    const res = await GET(req);
    expect(res.status).toBe(401);
  });

  it("returns paginated notifications list", async () => {
    const prisma = await getPrismaMock();
    const row = {
      id: "n1",
      type: "PEER_REVIEW_FEEDBACK_RECEIVED",
      title: "New peer feedback",
      message: "Alice submitted feedback.",
      metadata: null,
      isRead: false,
      readAt: null,
      createdAt: new Date(),
    };
    prisma.notification.count.mockResolvedValue(1);
    prisma.notification.findMany.mockResolvedValue([row]);

    const req = new Request("http://localhost/api/notifications") as never;
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.data).toHaveLength(1);
    expect(body.data[0].id).toBe("n1");
    expect(body.pagination.totalCount).toBe(1);
  });
});

describe("PATCH /api/notifications/[id]/read", () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    const getUser = await getAuthMock();
    getUser.mockResolvedValue({ userId: "user-1" });
  });

  afterEach(() => vi.resetAllMocks());

  it("returns 401 when unauthenticated", async () => {
    const getUser = await getAuthMock();
    getUser.mockResolvedValue({ userId: null });

    const req = new Request("http://localhost/api/notifications/n1", { method: "PATCH" }) as never;
    const res = await PATCH_READ(req, { params: Promise.resolve({ id: "n1" }) });
    expect(res.status).toBe(401);
  });

  it("marks a notification as read and returns updated record", async () => {
    const prisma = await getPrismaMock();
    const now = new Date();
    prisma.notification.findFirst.mockResolvedValue({ id: "n1", userId: "user-1" });
    prisma.notification.update.mockResolvedValue({ id: "n1", isRead: true, readAt: now });

    const req = new Request("http://localhost/api/notifications/n1", { method: "PATCH" }) as never;
    const res = await PATCH_READ(req, { params: Promise.resolve({ id: "n1" }) });
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.data.isRead).toBe(true);
  });

  it("returns 404 when notification not found", async () => {
    const prisma = await getPrismaMock();
    prisma.notification.findFirst.mockResolvedValue(null);

    const req = new Request("http://localhost/api/notifications/bad", { method: "PATCH" }) as never;
    const res = await PATCH_READ(req, { params: Promise.resolve({ id: "bad" }) });
    expect(res.status).toBe(404);
  });
});

describe("POST /api/notifications/read-all", () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    const getUser = await getAuthMock();
    getUser.mockResolvedValue({ userId: "user-1" });
  });

  afterEach(() => vi.resetAllMocks());

  it("returns 401 when unauthenticated", async () => {
    const getUser = await getAuthMock();
    getUser.mockResolvedValue({ userId: null });

    const res = await POST_READ_ALL();
    expect(res.status).toBe(401);
  });

  it("marks all notifications as read and returns count", async () => {
    const prisma = await getPrismaMock();
    prisma.notification.updateMany.mockResolvedValue({ count: 4 });

    const res = await POST_READ_ALL();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.data.updated).toBe(4);
    expect(prisma.notification.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: "user-1", isRead: false }),
      }),
    );
  });
});
