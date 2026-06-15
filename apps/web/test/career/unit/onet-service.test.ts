import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Hoisted mocks — must appear before any imports of the modules under test
// ---------------------------------------------------------------------------

vi.mock("@/lib/cache", () => ({
  getCache: vi.fn(),
  setCache: vi.fn(),
}));

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

vi.mock("@/lib/career/helpers/sleep", () => ({
  sleep: vi.fn().mockResolvedValue(undefined),
}));

// ---------------------------------------------------------------------------
// Imports AFTER mocks are hoisted
// ---------------------------------------------------------------------------

import { ONetService } from "@/lib/career/service";

import {
  MOCK_MNM_SEARCH_RESPONSE,
  MOCK_OCCUPATION_DETAIL_RESPONSE,
  MOCK_SKILLS_RESPONSE,
  MOCK_KNOWLEDGE_RESPONSE,
  MOCK_ABILITIES_RESPONSE,
  MOCK_EDUCATION_RESPONSE,
  MOCK_CAREER_CLUSTERS_RESPONSE,
} from "../fixtures/onet-responses";

// ---------------------------------------------------------------------------
// Typed mock accessors
// ---------------------------------------------------------------------------

async function getMockedCache() {
  const mod = await import("@/lib/cache");
  return {
    getCache: mod.getCache as ReturnType<typeof vi.fn>,
    setCache: mod.setCache as ReturnType<typeof vi.fn>,
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const TEST_CONFIG = {
  apiKey: "test-api-key",
  maxRetries: 0, // disable retries by default for faster tests
};

function mockFetchSuccess(body: unknown): void {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    ),
  );
}

function mockFetchError(status: number, body?: unknown): void {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify(body ?? { error: "fail" }), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    ),
  );
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

beforeEach(async () => {
  const { getCache, setCache } = await getMockedCache();
  getCache.mockResolvedValue(null);
  setCache.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("ONetService constructor", () => {
  it("throws when API key is missing", () => {
    expect(() => new ONetService({ apiKey: "" })).toThrow(
      "O*NET API key is required",
    );
  });

  it("constructs successfully with valid API key", () => {
    expect(() => new ONetService(TEST_CONFIG)).not.toThrow();
  });

  it("throws when maxRetries is negative", () => {
    expect(() => new ONetService({ ...TEST_CONFIG, maxRetries: -1 })).toThrow(
      "O*NET maxRetries must be a non-negative integer",
    );
  });

  it("throws when maxRetries is not an integer", () => {
    expect(() => new ONetService({ ...TEST_CONFIG, maxRetries: 1.5 })).toThrow(
      "O*NET maxRetries must be a non-negative integer",
    );
  });

  it("allows maxRetries of 0", () => {
    expect(() => new ONetService({ ...TEST_CONFIG, maxRetries: 0 })).not.toThrow();
  });
});

describe("ONetService.searchOccupations", () => {
  it("returns parsed search results on success", async () => {
    mockFetchSuccess(MOCK_MNM_SEARCH_RESPONSE);
    const service = new ONetService(TEST_CONFIG);

    const result = await service.searchOccupations("software");

    expect(result.career).toHaveLength(2);
    expect(result.career[0].code).toBe("15-1252.00");
    expect(result.total).toBe(2);
  });

  it("includes start/end params when provided", async () => {
    mockFetchSuccess(MOCK_MNM_SEARCH_RESPONSE);
    const service = new ONetService(TEST_CONFIG);

    await service.searchOccupations("software", { start: 1, end: 10 });

    const fetchCall = vi.mocked(fetch).mock.calls[0];
    const url = new URL(fetchCall[0] as string);
    expect(url.searchParams.get("start")).toBe("1");
    expect(url.searchParams.get("end")).toBe("10");
  });

  it("normalizes keyword for cache key consistency", async () => {
    mockFetchSuccess(MOCK_MNM_SEARCH_RESPONSE);
    const service = new ONetService(TEST_CONFIG);
    const { getCache } = await getMockedCache();

    await service.searchOccupations("  Software  ");

    expect(getCache).toHaveBeenCalledWith("onet:search:software::");
  });
});

describe("ONetService.getOccupationDetails", () => {
  it("returns full occupation details on success", async () => {
    mockFetchSuccess(MOCK_OCCUPATION_DETAIL_RESPONSE);
    const service = new ONetService(TEST_CONFIG);

    const result = await service.getOccupationDetails("15-1252.00");

    expect(result.code).toBe("15-1252.00");
    expect(result.title).toBe("Software Developers");
    expect(result.description).toBeTruthy();
  });

  it("uses the correct API path", async () => {
    mockFetchSuccess(MOCK_OCCUPATION_DETAIL_RESPONSE);
    const service = new ONetService(TEST_CONFIG);

    await service.getOccupationDetails("15-1252.00");

    const fetchCall = vi.mocked(fetch).mock.calls[0];
    const url = new URL(fetchCall[0] as string);
    expect(url.pathname).toBe("/online/occupations/15-1252.00/");
  });
});

describe("ONetService.getSkills", () => {
  it("returns the element array from the response", async () => {
    mockFetchSuccess(MOCK_SKILLS_RESPONSE);
    const service = new ONetService(TEST_CONFIG);

    const result = await service.getSkills("15-1252.00");

    expect(result).toHaveLength(3);
    expect(result[0].name).toBe("Programming");
    expect(result[0].importance).toBe(88);
  });

  it("uses the correct API path", async () => {
    mockFetchSuccess(MOCK_SKILLS_RESPONSE);
    const service = new ONetService(TEST_CONFIG);

    await service.getSkills("15-1252.00");

    const fetchCall = vi.mocked(fetch).mock.calls[0];
    const url = new URL(fetchCall[0] as string);
    expect(url.pathname).toBe("/online/occupations/15-1252.00/details/skills");
  });
});

describe("ONetService.getKnowledge", () => {
  it("returns the element array from the response", async () => {
    mockFetchSuccess(MOCK_KNOWLEDGE_RESPONSE);
    const service = new ONetService(TEST_CONFIG);

    const result = await service.getKnowledge("15-1252.00");

    expect(result).toHaveLength(2);
    expect(result[0].name).toBe("Computers and Electronics");
  });
});

describe("ONetService.getAbilities", () => {
  it("returns the element array from the response", async () => {
    mockFetchSuccess(MOCK_ABILITIES_RESPONSE);
    const service = new ONetService(TEST_CONFIG);

    const result = await service.getAbilities("15-1252.00");

    expect(result).toHaveLength(2);
    expect(result[0].name).toBe("Deductive Reasoning");
  });
});

describe("ONetService.getEducationRequirements", () => {
  it("returns parsed education data on success", async () => {
    mockFetchSuccess(MOCK_EDUCATION_RESPONSE);
    const service = new ONetService(TEST_CONFIG);

    const result = await service.getEducationRequirements("15-1252.00");

    expect(result.response).toHaveLength(3);
    expect(result.response[0].title).toBe("Bachelor's degree");
    expect(result.response[0].percentage_of_respondents).toBe(65);
  });
});

describe("ONetService.getCareerClusters", () => {
  it("returns career cluster list on success", async () => {
    mockFetchSuccess(MOCK_CAREER_CLUSTERS_RESPONSE);
    const service = new ONetService(TEST_CONFIG);

    const result = await service.getCareerClusters();

    expect(result).toHaveLength(2);
    expect(result[0].title).toBe("Information Technology");
  });
});

describe("API key auth", () => {
  it("sends correct X-API-Key header", async () => {
    mockFetchSuccess(MOCK_MNM_SEARCH_RESPONSE);
    const service = new ONetService(TEST_CONFIG);

    await service.searchOccupations("test");

    const fetchCall = vi.mocked(fetch).mock.calls[0];
    const init = fetchCall[1] as RequestInit;
    const headers = init.headers as Record<string, string>;
    expect(headers["X-API-Key"]).toBe("test-api-key");
  });

  it("sends Accept: application/json header", async () => {
    mockFetchSuccess(MOCK_MNM_SEARCH_RESPONSE);
    const service = new ONetService(TEST_CONFIG);

    await service.searchOccupations("test");

    const fetchCall = vi.mocked(fetch).mock.calls[0];
    const init = fetchCall[1] as RequestInit;
    const headers = init.headers as Record<string, string>;
    expect(headers.Accept).toBe("application/json");
  });
});

describe("caching", () => {
  it("returns cached data without calling fetch", async () => {
    const { getCache } = await getMockedCache();
    getCache.mockResolvedValue(MOCK_MNM_SEARCH_RESPONSE);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const service = new ONetService(TEST_CONFIG);
    const result = await service.searchOccupations("software");

    expect(result.career).toHaveLength(2);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("caches fresh API responses", async () => {
    mockFetchSuccess(MOCK_SKILLS_RESPONSE);
    const { setCache } = await getMockedCache();
    const service = new ONetService(TEST_CONFIG);

    await service.getSkills("15-1252.00");

    expect(setCache).toHaveBeenCalledWith(
      "onet:skills:15-1252.00",
      MOCK_SKILLS_RESPONSE,
      86400,
    );
  });

  it("falls through to API when getCache throws", async () => {
    const { getCache } = await getMockedCache();
    getCache.mockRejectedValue(new Error("Redis down"));
    mockFetchSuccess(MOCK_SKILLS_RESPONSE);
    const service = new ONetService(TEST_CONFIG);

    const result = await service.getSkills("15-1252.00");

    expect(result).toHaveLength(3);
  });

  it("returns data even when setCache throws", async () => {
    const { setCache } = await getMockedCache();
    setCache.mockRejectedValue(new Error("Redis down"));
    mockFetchSuccess(MOCK_SKILLS_RESPONSE);
    const service = new ONetService(TEST_CONFIG);

    const result = await service.getSkills("15-1252.00");

    expect(result).toHaveLength(3);
  });
});

describe("retry logic", () => {
  it("retries on 500 and succeeds", async () => {
    const service = new ONetService({ ...TEST_CONFIG, maxRetries: 2 });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "Internal Server Error" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(MOCK_SKILLS_RESPONSE), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await service.getSkills("15-1252.00");

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result).toHaveLength(3);
  });

  it("does NOT retry on 401", async () => {
    const service = new ONetService({ ...TEST_CONFIG, maxRetries: 2 });
    mockFetchError(401, { error: "Unauthorized" });

    await expect(service.getSkills("15-1252.00")).rejects.toThrow(
      "O*NET authentication failed",
    );
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
  });

  it("does NOT retry on 404", async () => {
    const service = new ONetService({ ...TEST_CONFIG, maxRetries: 2 });
    mockFetchError(404, { error: "Not Found" });

    await expect(service.getSkills("15-1252.00")).rejects.toThrow();
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
  });

  it("throws after max retries exhausted", async () => {
    const service = new ONetService({ ...TEST_CONFIG, maxRetries: 1 });
    mockFetchError(500, { error: "Server Error" });

    await expect(service.getSkills("15-1252.00")).rejects.toThrow();
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2); // initial + 1 retry
  });

  it("retries on network errors (TypeError)", async () => {
    const service = new ONetService({ ...TEST_CONFIG, maxRetries: 1 });
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValueOnce(
        new Response(JSON.stringify(MOCK_SKILLS_RESPONSE), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await service.getSkills("15-1252.00");

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result).toHaveLength(3);
  });

  it("does NOT retry Zod validation errors", async () => {
    const service = new ONetService({ ...TEST_CONFIG, maxRetries: 2 });
    // Return invalid response that won't pass Zod validation (missing required fields)
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ invalid: "schema" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    // Should throw a wrapped provider error (not a ZodError directly, as the service wraps errors)
    await expect(service.getSkills("15-1252.00")).rejects.toThrow(
      "Failed to fetch data from O*NET.",
    );
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1); // No retries on validation errors
  });
});

describe("error wrapping", () => {
  it("wraps 401 errors with auth message", async () => {
    mockFetchError(401);
    const service = new ONetService(TEST_CONFIG);

    await expect(service.searchOccupations("test")).rejects.toThrow(
      "O*NET authentication failed. Check ONET_API_KEY environment variable.",
    );
  });

  it("wraps 429 errors with rate limit message", async () => {
    mockFetchError(429);
    const service = new ONetService(TEST_CONFIG);

    await expect(service.searchOccupations("test")).rejects.toThrow(
      "O*NET API rate limit reached. Please retry shortly.",
    );
  });

  it("wraps generic errors with fallback message", async () => {
    mockFetchError(400);
    const service = new ONetService(TEST_CONFIG);

    await expect(service.searchOccupations("test")).rejects.toThrow(
      "Failed to fetch data from O*NET.",
    );
  });
});
