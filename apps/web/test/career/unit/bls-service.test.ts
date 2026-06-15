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

import { BLSService } from "@/lib/career/service";

import {
  MOCK_BLS_WAGE_RESPONSE,
  MOCK_BLS_GROWTH_RESPONSE,
  MOCK_BLS_MULTI_WAGE_RESPONSE,
  MOCK_BLS_ERROR_RESPONSE,
  MOCK_BLS_INVALID_SERIES_RESPONSE,
  MOCK_BLS_UNAVAILABLE_VALUES_RESPONSE,
  MOCK_BLS_RATE_LIMIT_RESPONSE,
  MOCK_BLS_MULTI_YEAR_RESPONSE,
} from "../fixtures/bls-responses";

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
  apiKey: "test-bls-key",
  maxRetries: 0,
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

function mockFetchSequence(responses: Array<{ status: number; body: unknown }>): void {
  const mockFn = vi.fn();
  for (const res of responses) {
    mockFn.mockResolvedValueOnce(
      new Response(JSON.stringify(res.body), {
        status: res.status,
        headers: { "Content-Type": "application/json" },
      }),
    );
  }
  vi.stubGlobal("fetch", mockFn);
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

describe("BLSService constructor", () => {
  it("throws when API key is missing", () => {
    expect(() => new BLSService({ apiKey: "" })).toThrow(
      "BLS API key is required",
    );
  });

  it("constructs successfully with valid API key", () => {
    expect(() => new BLSService(TEST_CONFIG)).not.toThrow();
  });

  it("throws when maxRetries is negative", () => {
    expect(() => new BLSService({ ...TEST_CONFIG, maxRetries: -1 })).toThrow(
      "BLS maxRetries must be a non-negative integer",
    );
  });

  it("throws when maxRetries is not an integer", () => {
    expect(() => new BLSService({ ...TEST_CONFIG, maxRetries: 1.5 })).toThrow(
      "BLS maxRetries must be a non-negative integer",
    );
  });

  it("allows maxRetries of 0", () => {
    expect(() => new BLSService({ ...TEST_CONFIG, maxRetries: 0 })).not.toThrow();
  });
});

describe("BLSService.getWageData", () => {
  it("returns parsed wage data on success", async () => {
    mockFetchSuccess(MOCK_BLS_WAGE_RESPONSE);
    const service = new BLSService(TEST_CONFIG);

    const result = await service.getWageData("15-1252");

    expect(result.blsCode).toBe("15-1252");
    expect(result.medianSalary).toBe(132270);
    expect(result.salaryRange).toEqual({
      p10: 67000,
      p25: 91000,
      median: 132270,
      p75: 168000,
      p90: 200000,
    });
    expect(result.employment).toBe(1847900);
  });

  it("throws on invalid BLS code format", async () => {
    const service = new BLSService(TEST_CONFIG);

    await expect(service.getWageData("15-1252.00")).rejects.toThrow(
      "Invalid BLS SOC code format",
    );
  });

  it("sends POST request with correct body", async () => {
    mockFetchSuccess(MOCK_BLS_WAGE_RESPONSE);
    const service = new BLSService(TEST_CONFIG);

    await service.getWageData("15-1252");

    const fetchCall = vi.mocked(fetch).mock.calls[0];
    expect(fetchCall[1]?.method).toBe("POST");

    const body = JSON.parse(fetchCall[1]?.body as string);
    expect(body.registrationkey).toBe("test-bls-key");
    expect(body.seriesid).toHaveLength(6);
    expect(body.seriesid).toContain("OEUM000000000000015125204"); // median
    expect(body.startyear).toBeDefined();
    expect(body.endyear).toBeDefined();
  });

  it("handles series with no data gracefully", async () => {
    mockFetchSuccess(MOCK_BLS_INVALID_SERIES_RESPONSE);
    const service = new BLSService(TEST_CONFIG);

    const result = await service.getWageData("15-1252");

    expect(result.medianSalary).toBe(132270);
    expect(result.salaryRange.p10).toBeNull();
    expect(result.salaryRange.p25).toBeNull();
    expect(result.salaryRange.p75).toBe(168000);
  });

  it("maps BLS unavailable value '-' to null", async () => {
    mockFetchSuccess(MOCK_BLS_UNAVAILABLE_VALUES_RESPONSE);
    const service = new BLSService(TEST_CONFIG);

    const result = await service.getWageData("15-1252");

    expect(result.salaryRange.p10).toBeNull();
  });

  it("maps BLS above-threshold value '#' to null", async () => {
    mockFetchSuccess(MOCK_BLS_UNAVAILABLE_VALUES_RESPONSE);
    const service = new BLSService(TEST_CONFIG);

    const result = await service.getWageData("15-1252");

    expect(result.salaryRange.p25).toBeNull();
  });

  it("picks the latest year when multiple years are returned", async () => {
    mockFetchSuccess(MOCK_BLS_MULTI_YEAR_RESPONSE);
    const service = new BLSService(TEST_CONFIG);

    const result = await service.getWageData("15-1252");

    // Should use 2024 value (132270) not 2023 (127260)
    expect(result.medianSalary).toBe(132270);
  });
});

describe("BLSService.getGrowthData", () => {
  it("returns parsed growth data on success", async () => {
    mockFetchSuccess(MOCK_BLS_GROWTH_RESPONSE);
    const service = new BLSService(TEST_CONFIG);

    const result = await service.getGrowthData("15-1252");

    expect(result.blsCode).toBe("15-1252");
    expect(result.growthPercent).toBe(17.0);
    expect(result.educationTypical).toBe("Bachelor's degree");
  });

  it("throws on invalid BLS code format", async () => {
    const service = new BLSService(TEST_CONFIG);

    await expect(service.getGrowthData("invalid")).rejects.toThrow(
      "Invalid BLS SOC code format",
    );
  });

  it("handles missing growth series gracefully", async () => {
    mockFetchSuccess({
      status: "REQUEST_SUCCEEDED",
      responseTime: 100,
      message: [],
      Results: { series: [] },
    });
    const service = new BLSService(TEST_CONFIG);

    const result = await service.getGrowthData("15-1252");

    expect(result.growthPercent).toBeNull();
    expect(result.educationTypical).toBeNull();
  });
});

describe("BLSService.getMultipleWageData", () => {
  it("returns Map with data for multiple occupations", async () => {
    mockFetchSuccess(MOCK_BLS_MULTI_WAGE_RESPONSE);
    const service = new BLSService(TEST_CONFIG);

    const result = await service.getMultipleWageData(["15-1252", "29-1141"]);

    expect(result.size).toBe(2);
    expect(result.get("15-1252")?.medianSalary).toBe(132270);
    expect(result.get("29-1141")?.medianSalary).toBe(86070);
  });

  it("skips cached occupations and only fetches missing", async () => {
    const { getCache } = await getMockedCache();
    getCache.mockImplementation(async (key: string) => {
      if (key === "bls:wages:15-1252") {
        return MOCK_BLS_WAGE_RESPONSE;
      }
      return null;
    });

    // Only the second occupation should trigger a fetch
    const singleResponse = {
      status: "REQUEST_SUCCEEDED",
      responseTime: 100,
      message: [],
      Results: {
        series: MOCK_BLS_MULTI_WAGE_RESPONSE.Results.series.filter((s) =>
          s.seriesID.includes("291141"),
        ),
      },
    };
    mockFetchSuccess(singleResponse);
    const service = new BLSService(TEST_CONFIG);

    const result = await service.getMultipleWageData(["15-1252", "29-1141"]);

    expect(result.size).toBe(2);
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);

    // Verify the fetch only requested the uncached occupation
    const body = JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string);
    const hasCode15 = body.seriesid.some((id: string) => id.includes("151252"));
    const hasCode29 = body.seriesid.some((id: string) => id.includes("291141"));
    expect(hasCode15).toBe(false);
    expect(hasCode29).toBe(true);
  });

  it("throws on invalid BLS code in the array", async () => {
    const service = new BLSService(TEST_CONFIG);

    await expect(
      service.getMultipleWageData(["15-1252", "bad-code"]),
    ).rejects.toThrow("Invalid BLS SOC code format");
  });

  it("returns empty Map when given empty array", async () => {
    const service = new BLSService(TEST_CONFIG);

    const result = await service.getMultipleWageData([]);

    expect(result.size).toBe(0);
  });

  it("returns partial results when a batch fails", async () => {
    const { getCache } = await getMockedCache();

    // First code cached, second must be fetched but will fail
    getCache.mockImplementation(async (key: string) => {
      if (key === "bls:wages:15-1252") {
        return MOCK_BLS_WAGE_RESPONSE;
      }
      return null;
    });

    mockFetchError(500);
    const service = new BLSService(TEST_CONFIG);

    const result = await service.getMultipleWageData(["15-1252", "29-1141"]);

    // Should return cached result for 15-1252, but not 29-1141
    expect(result.size).toBe(1);
    expect(result.has("15-1252")).toBe(true);
    expect(result.has("29-1141")).toBe(false);
  });
});

describe("BLS API response status handling", () => {
  it("throws on REQUEST_NOT_PROCESSED status in JSON body", async () => {
    mockFetchSuccess(MOCK_BLS_ERROR_RESPONSE);
    const service = new BLSService(TEST_CONFIG);

    await expect(service.getWageData("15-1252")).rejects.toThrow();
  });

  it("throws on HTTP-level errors", async () => {
    mockFetchError(500);
    const service = new BLSService(TEST_CONFIG);

    await expect(service.getWageData("15-1252")).rejects.toThrow();
  });

  it("throws on 401 unauthorized", async () => {
    mockFetchError(401, { error: "Unauthorized" });
    const service = new BLSService(TEST_CONFIG);

    await expect(service.getWageData("15-1252")).rejects.toThrow();
  });
});

describe("caching", () => {
  it("returns cached data without calling fetch", async () => {
    const { getCache } = await getMockedCache();
    getCache.mockResolvedValue(MOCK_BLS_WAGE_RESPONSE);
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const service = new BLSService(TEST_CONFIG);

    const result = await service.getWageData("15-1252");

    expect(result.medianSalary).toBe(132270);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("caches fresh API responses", async () => {
    mockFetchSuccess(MOCK_BLS_WAGE_RESPONSE);
    const { setCache } = await getMockedCache();
    const service = new BLSService(TEST_CONFIG);

    await service.getWageData("15-1252");

    expect(setCache).toHaveBeenCalledWith(
      "bls:wages:15-1252",
      expect.objectContaining({ status: "REQUEST_SUCCEEDED" }),
      604800, // 7 days
    );
  });

  it("falls through to API when getCache throws", async () => {
    const { getCache } = await getMockedCache();
    getCache.mockRejectedValue(new Error("Redis down"));
    mockFetchSuccess(MOCK_BLS_WAGE_RESPONSE);
    const service = new BLSService(TEST_CONFIG);

    const result = await service.getWageData("15-1252");

    expect(result.medianSalary).toBe(132270);
  });

  it("returns data even when setCache throws", async () => {
    const { setCache } = await getMockedCache();
    setCache.mockRejectedValue(new Error("Redis down"));
    mockFetchSuccess(MOCK_BLS_WAGE_RESPONSE);
    const service = new BLSService(TEST_CONFIG);

    const result = await service.getWageData("15-1252");

    expect(result.medianSalary).toBe(132270);
  });
});

describe("retry logic", () => {
  it("retries on 500 and succeeds", async () => {
    mockFetchSequence([
      { status: 500, body: { error: "Internal Server Error" } },
      { status: 200, body: MOCK_BLS_WAGE_RESPONSE },
    ]);
    const service = new BLSService({ ...TEST_CONFIG, maxRetries: 1 });

    const result = await service.getWageData("15-1252");

    expect(result.medianSalary).toBe(132270);
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2);
  });

  it("does NOT retry on 401", async () => {
    mockFetchError(401, { error: "Unauthorized" });
    const service = new BLSService({ ...TEST_CONFIG, maxRetries: 2 });

    await expect(service.getWageData("15-1252")).rejects.toThrow();
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
  });

  it("throws after max retries exhausted", async () => {
    mockFetchError(500);
    const service = new BLSService({ ...TEST_CONFIG, maxRetries: 2 });

    await expect(service.getWageData("15-1252")).rejects.toThrow();
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(3); // initial + 2 retries
  });

  it("retries on network errors", async () => {
    const mockFn = vi.fn();
    mockFn.mockRejectedValueOnce(new TypeError("fetch failed"));
    mockFn.mockResolvedValueOnce(
      new Response(JSON.stringify(MOCK_BLS_WAGE_RESPONSE), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", mockFn);
    const service = new BLSService({ ...TEST_CONFIG, maxRetries: 1 });

    const result = await service.getWageData("15-1252");

    expect(result.medianSalary).toBe(132270);
    expect(mockFn).toHaveBeenCalledTimes(2);
  });
});

describe("error wrapping", () => {
  it("wraps 429 errors with rate limit message", async () => {
    mockFetchError(429, { error: "Too many requests" });
    const service = new BLSService(TEST_CONFIG);

    await expect(service.getWageData("15-1252")).rejects.toThrow(
      /daily query limit/i,
    );
  });

  it("wraps 401 errors with auth message", async () => {
    mockFetchError(401, { error: "Unauthorized" });
    const service = new BLSService(TEST_CONFIG);

    await expect(service.getWageData("15-1252")).rejects.toThrow(
      /BLS_API_KEY/,
    );
  });

  it("wraps generic errors with fallback message", async () => {
    mockFetchError(500, { error: "Internal Server Error" });
    const service = new BLSService(TEST_CONFIG);

    await expect(service.getWageData("15-1252")).rejects.toThrow(
      /Bureau of Labor Statistics/,
    );
  });
});

describe("series ID construction", () => {
  it("builds correct OEWS series IDs", async () => {
    mockFetchSuccess(MOCK_BLS_WAGE_RESPONSE);
    const service = new BLSService(TEST_CONFIG);

    await service.getWageData("15-1252");

    const body = JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string);
    // Verify median series ID structure: OEUM + area(7) + industry(6) + occupation(6) + datatype(2)
    expect(body.seriesid).toContain("OEUM000000000000015125204");
    // Verify all 6 data types are requested
    expect(body.seriesid).toHaveLength(6);
  });

  it("builds correct EP series IDs for growth data", async () => {
    mockFetchSuccess(MOCK_BLS_GROWTH_RESPONSE);
    const service = new BLSService(TEST_CONFIG);

    await service.getGrowthData("15-1252");

    const body = JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string);
    expect(body.seriesid).toContain("EUUM15125204"); // growth percent
    expect(body.seriesid).toContain("EUUM15125208"); // education typical
    expect(body.seriesid).toHaveLength(2);
  });

  it("strips hyphen from SOC code in occupation segment", async () => {
    mockFetchSuccess(MOCK_BLS_WAGE_RESPONSE);
    const service = new BLSService(TEST_CONFIG);

    await service.getWageData("15-1252");

    const body = JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string);
    // All series IDs should contain "151252" (no hyphen), not "15-1252"
    for (const id of body.seriesid) {
      expect(id).toContain("151252");
      expect(id).not.toContain("15-1252");
    }
  });
});
