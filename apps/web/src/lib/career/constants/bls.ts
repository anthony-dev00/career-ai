export const BLS_BASE_URL = "https://api.bls.gov/publicAPI/v2/timeseries/data/";
export const BLS_DEFAULT_MAX_RETRIES = 3;
export const BLS_DEFAULT_CACHE_TTL = 60 * 60 * 24 * 7; // 7 days — BLS data updates annually
/** Informational only — documents the BLS v2 registered-user daily cap. Not enforced in code. */
export const BLS_DAILY_QUERY_LIMIT = 500;
export const BLS_REQUEST_TIMEOUT_MS = 30_000; // 30 seconds

export const BLS_PROVIDER_ERROR_OPTS = {
  service: "BLS",
  fallbackMessage: "Failed to fetch data from the Bureau of Labor Statistics.",
  rateLimitMessage:
    "BLS API daily query limit reached (500 requests/day). Please retry tomorrow.",
  authMessage:
    "BLS authentication failed. Check BLS_API_KEY environment variable.",
} as const;

// ---------------------------------------------------------------------------
// OEWS (Occupational Employment & Wage Statistics) constants
// ---------------------------------------------------------------------------

export const OEWS_AREA_NATIONAL = "0000000";
export const OEWS_INDUSTRY_CROSS_INDUSTRY = "000000";

export const OEWS_DATA_TYPES = {
  ANNUAL_MEAN: "01",
  EMPLOYMENT: "02",
  ANNUAL_MEDIAN: "04",
  ANNUAL_10TH: "07",
  ANNUAL_25TH: "08",
  ANNUAL_75TH: "09",
  ANNUAL_90TH: "10",
} as const;

export const OEWS_WAGE_DATA_TYPES = [
  OEWS_DATA_TYPES.ANNUAL_MEDIAN,
  OEWS_DATA_TYPES.ANNUAL_10TH,
  OEWS_DATA_TYPES.ANNUAL_25TH,
  OEWS_DATA_TYPES.ANNUAL_75TH,
  OEWS_DATA_TYPES.ANNUAL_90TH,
  OEWS_DATA_TYPES.EMPLOYMENT,
] as const;

// ---------------------------------------------------------------------------
// EP (Employment Projections) constants
// ---------------------------------------------------------------------------

export const EP_DATA_TYPES = {
  EMPLOYMENT_BASE: "01",
  EMPLOYMENT_PROJECTED: "02",
  EMPLOYMENT_CHANGE_NUMBER: "03",
  EMPLOYMENT_CHANGE_PERCENT: "04",
  EDUCATION_TYPICAL: "08",
} as const;

export const EP_GROWTH_DATA_TYPES = [
  EP_DATA_TYPES.EMPLOYMENT_CHANGE_PERCENT,
  EP_DATA_TYPES.EDUCATION_TYPICAL,
] as const;

// BLS special string values that indicate missing/unavailable data
export const BLS_UNAVAILABLE_VALUE = "-";
export const BLS_ABOVE_THRESHOLD_VALUE = "#";

// BLS API response status value indicating success
export const BLS_SUCCESS_STATUS = "REQUEST_SUCCEEDED";

// BLS API limits
export const BLS_MAX_SERIES_PER_REQUEST = 50;
