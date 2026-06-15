/**
 * Re-exports shared OpenAI helpers scoped to the cv-workflow domain.
 */

import { z } from "zod";
import { callOpenAI as _callOpenAI } from "../../lib/openai";

export { toStrictSchema, getOpenAI } from "../../lib/openai";

export async function callOpenAI<T>(
  systemPrompt: string,
  userMessage: string,
  schema: z.ZodType<T>,
  schemaName: string,
): Promise<T> {
  return _callOpenAI(systemPrompt, userMessage, schema, schemaName, "cv-workflow");
}
