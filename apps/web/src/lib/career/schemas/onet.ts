import { z } from "zod";

import { ONET_CODE_REGEX, BLS_CODE_REGEX } from "../constants";

// ---------------------------------------------------------------------------
// Reusable building blocks
// ---------------------------------------------------------------------------

export const ONetCodeSchema = z
  .string()
  .regex(ONET_CODE_REGEX, "Invalid O*NET-SOC code format (expected XX-XXXX.XX)");

export const BlsCodeSchema = z
  .string()
  .regex(BLS_CODE_REGEX, "Invalid BLS SOC code format (expected XX-XXXX)");

const ONetTagsSchema = z
  .object({
    bright_outlook: z.boolean().optional(),
  })
  .passthrough();

const ONetPaginationSchema = z.object({
  start: z.number(),
  end: z.number(),
  total: z.number(),
  prev: z.string().optional(),
  next: z.string().optional(),
});

// ---------------------------------------------------------------------------
// Occupation references
// ---------------------------------------------------------------------------

export const ONetOccupationRefSchema = z
  .object({
    href: z.string(),
    code: ONetCodeSchema,
    title: z.string(),
    tags: ONetTagsSchema,
  })
  .passthrough();

// ---------------------------------------------------------------------------
// MNM keyword search — GET /mnm/search
// ---------------------------------------------------------------------------

export const ONetMnmSearchResultSchema = ONetPaginationSchema.extend({
  career: z.array(ONetOccupationRefSchema),
}).passthrough();

// ---------------------------------------------------------------------------
// OnLine keyword search — GET /online/search
// ---------------------------------------------------------------------------

export const ONetOnlineSearchResultSchema = ONetPaginationSchema.extend({
  occupation: z.array(ONetOccupationRefSchema),
}).passthrough();

// ---------------------------------------------------------------------------
// Element (shared by skills, knowledge, abilities, work activities)
// GET /online/occupations/{code}/details/skills etc.
// ---------------------------------------------------------------------------

export const ONetElementSchema = z
  .object({
    id: z.string(),
    related: z.string(),
    name: z.string(),
    description: z.string(),
    importance: z.number().optional(),
  })
  .passthrough();

export const ONetElementListSchema = ONetPaginationSchema.extend({
  element: z.array(ONetElementSchema),
}).passthrough();

// ---------------------------------------------------------------------------
// Tasks — GET /online/occupations/{code}/details/tasks
// ---------------------------------------------------------------------------

export const ONetTaskSchema = z
  .object({
    id: z.string(),
    related: z.string(),
    title: z.string(),
    importance: z.number().optional(),
    category: z.string().optional(),
  })
  .passthrough();

export const ONetTaskListSchema = ONetPaginationSchema.extend({
  task: z.array(ONetTaskSchema),
}).passthrough();

// ---------------------------------------------------------------------------
// Education — GET /online/occupations/{code}/details/education
// ---------------------------------------------------------------------------

export const ONetEducationLevelSchema = z
  .object({
    code: z.number(),
    title: z.string(),
    description: z.string().optional(),
    percentage_of_respondents: z.number().optional(),
  })
  .passthrough();

export const ONetEducationResponseSchema = z
  .object({
    response: z.array(ONetEducationLevelSchema),
  })
  .passthrough();

// ---------------------------------------------------------------------------
// Career clusters — GET /online/career_clusters/
// ---------------------------------------------------------------------------

export const ONetCareerClusterRefSchema = z
  .object({
    href: z.string(),
    title: z.string(),
    code: z.string().optional(),
    cluster_grouping: z.string().optional(),
  })
  .passthrough();

export const ONetCareerClusterListSchema = z.array(ONetCareerClusterRefSchema);

// ---------------------------------------------------------------------------
// Bright outlook — from occupation overview bright_outlook field
// ---------------------------------------------------------------------------

export const ONetBrightOutlookSchema = z
  .object({
    code: z.string(),
    title: z.string(),
  })
  .passthrough();

// ---------------------------------------------------------------------------
// Occupation overview — GET /online/occupations/{code}/
// ---------------------------------------------------------------------------

export const ONetOccupationDetailSchema = z
  .object({
    code: ONetCodeSchema,
    title: z.string(),
    tags: ONetTagsSchema,
    description: z.string(),
    sample_of_reported_titles: z.array(z.string()).optional(),
    also_see: z.array(ONetOccupationRefSchema).optional(),
    bright_outlook: z.array(ONetBrightOutlookSchema).optional(),
    updated: z
      .object({
        year: z.number(),
        contents: z.array(
          z
            .object({
              title: z.string(),
              source: z.string().optional(),
              year: z.number().optional(),
            })
            .passthrough(),
        ),
      })
      .optional(),
    summary_contents: z.array(z.object({ href: z.string(), title: z.string() })).optional(),
    details_contents: z.array(z.object({ href: z.string(), title: z.string() })).optional(),
    custom_contents: z.array(z.object({ href: z.string(), title: z.string() })).optional(),
  })
  .passthrough();
