import type { z } from "zod";

import type {
  ONetOccupationRefSchema,
  ONetMnmSearchResultSchema,
  ONetOnlineSearchResultSchema,
  ONetElementSchema,
  ONetElementListSchema,
  ONetTaskSchema,
  ONetTaskListSchema,
  ONetEducationLevelSchema,
  ONetEducationResponseSchema,
  ONetCareerClusterRefSchema,
  ONetBrightOutlookSchema,
  ONetOccupationDetailSchema,
} from "../schemas";

export type ONetOccupationRef = z.infer<typeof ONetOccupationRefSchema>;
export type ONetMnmSearchResult = z.infer<typeof ONetMnmSearchResultSchema>;
export type ONetOnlineSearchResult = z.infer<typeof ONetOnlineSearchResultSchema>;
export type ONetElement = z.infer<typeof ONetElementSchema>;
export type ONetElementList = z.infer<typeof ONetElementListSchema>;
export type ONetTask = z.infer<typeof ONetTaskSchema>;
export type ONetTaskList = z.infer<typeof ONetTaskListSchema>;
export type ONetEducationLevel = z.infer<typeof ONetEducationLevelSchema>;
export type ONetEducationResponse = z.infer<typeof ONetEducationResponseSchema>;
export type ONetCareerClusterRef = z.infer<typeof ONetCareerClusterRefSchema>;
export type ONetBrightOutlook = z.infer<typeof ONetBrightOutlookSchema>;
export type ONetOccupationDetail = z.infer<typeof ONetOccupationDetailSchema>;

export interface ONetServiceConfig {
  apiKey?: string;
  baseUrl?: string;
  maxRetries?: number;
  cacheTtl?: number;
}

export interface ONetRequestError extends Error {
  status?: number;
  body?: unknown;
}
