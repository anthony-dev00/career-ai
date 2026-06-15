/**
 * CV Analysis Constants & Configuration
 *
 * Essential backend configuration, file constraints, and error messages.
 */

// ===== WORKFLOW IDS =====

export const CV_WORKFLOW_ID = "cvAnalysisWorkflow";

// ===== API CONFIGURATION =====

export const CV_API_CONFIG = {
  BASE_URL: process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8000",
  ENDPOINTS: {
    ANALYZE: "/cv/sessions",
    ANALYZE_BY_ID: (id: string) => `/cv/sessions/${id}`,
    START_ANALYSIS: (id: string) => `/cv/sessions/${id}/start`,
    STREAM_ANALYSIS: (id: string) => `/cv/sessions/${id}/stream`,
    SESSION_STATUS: (id: string) => `/cv/sessions/${id}/status`,
    SESSION_RESULTS: (id: string) => `/cv/sessions/${id}/results`,
  },
  TIMEOUT: 30000, // 30 seconds
  MAX_RETRIES: 3,
  RETRY_DELAY: 1000, // 1 second base delay
  MAX_RETRY_DELAY: 10000, // 10 seconds max delay
} as const;

// ===== FILE UPLOAD CONSTRAINTS =====

export const FILE_CONSTRAINTS = {
  MAX_SIZE: 10 * 1024 * 1024, // 10MB
  ALLOWED_TYPES: ["application/pdf"],
  ALLOWED_EXTENSIONS: [".pdf"],
} as const;

// ===== SSE CONFIGURATION =====

export const SSE_CONFIG = {
  RECONNECT_INTERVAL: 1000, // 1 second
  MAX_RECONNECT_ATTEMPTS: 5,
  CONNECTION_TIMEOUT: 5000, // 5 seconds
} as const;

// ===== ERROR MESSAGES =====

export const ERROR_MESSAGES = {
  NETWORK: "Network error. Please check your connection and try again.",
  TIMEOUT: "Request timed out. Please try again.",
  FILE_TOO_LARGE: `File size must be less than ${
    FILE_CONSTRAINTS.MAX_SIZE / (1024 * 1024)
  }MB`,
  INVALID_FILE_TYPE: "Only PDF files are supported",
  ANALYSIS_NOT_FOUND: "Analysis session not found",
  UNAUTHORIZED: "You are not authorized to access this analysis",
  SERVER_ERROR: "Server error. Please try again later.",
  UNKNOWN: "An unexpected error occurred",
} as const;

// ===== SUCCESS MESSAGES =====

export const SUCCESS_MESSAGES = {
  FILE_UPLOADED: "File uploaded successfully",
  ANALYSIS_STARTED: "Resume analysis has started",
  ANALYSIS_COMPLETED: "Resume analysis completed successfully",
} as const;

// ===== DEVELOPMENT SETTINGS =====

export const DEV_SETTINGS = {
  ENABLE_MOCK_DATA:
    process.env.NODE_ENV === "development" &&
    process.env.ENABLE_MOCK_CV_DATA === "true",
  LOG_API_CALLS: process.env.NODE_ENV === "development",
  ENABLE_DEBUG_MODE: process.env.NODE_ENV === "development",
} as const;

// ===== SIMULATION SETTINGS =====

export { INTERACTION_TURN_LIMIT } from "@/lib/simulation/generation/constants";
