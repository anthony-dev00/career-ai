import { vi, beforeEach } from "vitest";
import { resetSeq } from "@thorneai/test-utils";

beforeEach(() => { resetSeq(); });

// Mock the logger globally for unit tests — prevents pino output noise
vi.mock("../../src/lib/logger", () => ({
  logger: {
    fatal: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
    trace: vi.fn(),
    child: vi.fn().mockReturnThis(),
  },
}));
