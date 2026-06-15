import OpenAI from "openai";
import { z } from "zod";
import { mastraLogger } from "../logger";
import { coerceArrayFields } from "../workflows/cv/normalize";

let _openai: OpenAI | null = null;

export function getOpenAI(): OpenAI {
  if (!_openai) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error("OPENAI_API_KEY is not set");
    _openai = new OpenAI({ apiKey });
  }
  return _openai;
}

const MODEL = process.env.OPENAI_MODEL ?? "gpt-5-mini";

export function toStrictSchema(schema: z.ZodTypeAny): z.ZodTypeAny {
  if (schema instanceof z.ZodOptional) {
    return toStrictSchema(schema.unwrap()).nullable().optional();
  }
  if (schema instanceof z.ZodNullable) {
    return z.nullable(toStrictSchema((schema as z.ZodNullable<z.ZodTypeAny>).unwrap()));
  }
  if (schema instanceof z.ZodDefault) {
    return toStrictSchema(schema.removeDefault()).default(
      (schema._def as { defaultValue: () => unknown }).defaultValue(),
    );
  }
  if (schema instanceof z.ZodObject) {
    const shape = schema._def.shape() as Record<string, z.ZodTypeAny>;
    const newShape: Record<string, z.ZodTypeAny> = {};
    for (const [k, v] of Object.entries(shape)) {
      newShape[k] = toStrictSchema(v);
    }
    return z.object(newShape);
  }
  if (schema instanceof z.ZodArray) {
    return z.array(toStrictSchema(schema.element));
  }
  if (schema instanceof z.ZodRecord) {
    return z.record(toStrictSchema(schema.valueSchema));
  }
  if (schema instanceof z.ZodUnion) {
    const options = (schema as z.ZodUnion<[z.ZodTypeAny, ...z.ZodTypeAny[]]>).options as [z.ZodTypeAny, z.ZodTypeAny, ...z.ZodTypeAny[]];
    return z.union(options.map(toStrictSchema) as [z.ZodTypeAny, z.ZodTypeAny, ...z.ZodTypeAny[]]);
  }
  if (schema instanceof z.ZodDiscriminatedUnion) {
    const du = schema as z.ZodDiscriminatedUnion<string, z.ZodDiscriminatedUnionOption<string>[]>;
    const mappedOptions = du.options.map((o) => toStrictSchema(o)) as z.ZodDiscriminatedUnionOption<string>[];
    return z.discriminatedUnion(du.discriminator, mappedOptions as [z.ZodDiscriminatedUnionOption<string>, ...z.ZodDiscriminatedUnionOption<string>[]]);
  }
  return schema;
}

export async function callOpenAI<T>(
  systemPrompt: string,
  userMessage: string,
  schema: z.ZodType<T>,
  schemaName: string,
  domain = "openai",
): Promise<T> {
  const { zodTextFormat } = await import("openai/helpers/zod");
  const logger = mastraLogger.child({ domain });

  const strictSchema = toStrictSchema(schema as z.ZodTypeAny) as z.ZodType<T>;
  const model = MODEL;

  logger.info("callOpenAI start", { schema: schemaName, model });

  const response = await getOpenAI().responses.parse({
    model,
    instructions: systemPrompt,
    input: userMessage,
    text: { format: zodTextFormat(strictSchema, schemaName) },
  });

  const parsed = response.output_parsed;
  if (parsed !== null && parsed !== undefined) {
    const coerced = coerceArrayFields(parsed as unknown);
    const result = schema.safeParse(coerced);
    if (!result.success) {
      logger.warn("callOpenAI schema validation failed", { schema: schemaName, errors: result.error.flatten() });
    } else {
      logger.info("callOpenAI success", { schema: schemaName });
    }
    return result.success ? result.data : (coerced as T);
  }

  const rawText = response.output_text?.trim();
  if (rawText) {
    logger.warn("callOpenAI falling back to raw text parse", { schema: schemaName });
    const json = JSON.parse(rawText) as unknown;
    const coerced = coerceArrayFields(json);
    const result = schema.safeParse(coerced);
    if (!result.success) {
      logger.warn("callOpenAI raw text schema validation failed", { schema: schemaName, errors: result.error.flatten() });
    }
    return result.success ? result.data : (coerced as T);
  }

  logger.error("callOpenAI returned no data", { schema: schemaName });
  throw new Error(`OpenAI responses.parse returned no data for schema: ${schemaName}`);
}
