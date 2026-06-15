const configuredPrintAppUrl =
  process.env.PRINT_APP_URL?.trim() ||
  process.env.NEXT_PUBLIC_PRINT_APP_URL?.trim() ||
  (process.env.NODE_ENV !== "production" ? "http://localhost:3200" : undefined);

export const PRINT_APP_URL: string | undefined = configuredPrintAppUrl
  ? configuredPrintAppUrl.replace(/\/+$/, "")
  : undefined;

export const PRINT_PDF_TIMEOUT_MS = 60_000;
export const PRINT_PREVIEW_TIMEOUT_MS = 45_000;
