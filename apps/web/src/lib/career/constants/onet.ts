export const ONET_CODE_REGEX = /^\d{2}-\d{4}\.\d{2}$/;
export const BLS_CODE_REGEX = /^\d{2}-\d{4}$/;
export const DEFAULT_BASE_URL = "https://api-v2.onetcenter.org";
export const DEFAULT_MAX_RETRIES = 3;
export const DEFAULT_CACHE_TTL = 60 * 60 * 24; // 24 hours

export const PROVIDER_ERROR_OPTS = {
  service: "O*NET",
  fallbackMessage: "Failed to fetch data from O*NET.",
  rateLimitMessage: "O*NET API rate limit reached. Please retry shortly.",
  authMessage: "O*NET authentication failed. Check ONET_API_KEY environment variable.",
} as const;
