import { describe, it, expect } from "vitest";
import { z } from "zod";
import { toStrictSchema } from "../openai";

describe("toStrictSchema", () => {
  it("makes optional fields nullable", () => {
    const schema = z.object({ name: z.string().optional() });
    const strict = toStrictSchema(schema) as z.ZodObject<Record<string, z.ZodTypeAny>>;
    const shape = strict._def.shape() as Record<string, z.ZodTypeAny>;
    // The field should accept null after transformation
    expect(shape.name.safeParse(null).success).toBe(true);
  });

  it("leaves required fields required", () => {
    const schema = z.object({ id: z.string() });
    const strict = toStrictSchema(schema) as z.ZodObject<Record<string, z.ZodTypeAny>>;
    const shape = strict._def.shape() as Record<string, z.ZodTypeAny>;
    expect(shape.id.safeParse(null).success).toBe(false);
    expect(shape.id.safeParse("abc").success).toBe(true);
  });

  it("recurses into nested objects", () => {
    const schema = z.object({
      address: z.object({ city: z.string().optional() }),
    });
    const strict = toStrictSchema(schema) as z.ZodObject<Record<string, z.ZodTypeAny>>;
    const shape = strict._def.shape() as Record<string, z.ZodTypeAny>;
    const addressShape = (shape.address as z.ZodObject<Record<string, z.ZodTypeAny>>)._def.shape();
    expect(addressShape.city.safeParse(null).success).toBe(true);
  });

  it("recurses into arrays", () => {
    const schema = z.object({
      tags: z.array(z.object({ label: z.string().optional() })),
    });
    const strict = toStrictSchema(schema) as z.ZodObject<Record<string, z.ZodTypeAny>>;
    const shape = strict._def.shape() as Record<string, z.ZodTypeAny>;
    const itemShape = (
      (shape.tags as z.ZodArray<z.ZodObject<Record<string, z.ZodTypeAny>>>).element
    )._def.shape();
    expect(itemShape.label.safeParse(null).success).toBe(true);
  });

  it("handles ZodNullable fields without double-wrapping", () => {
    const schema = z.object({ score: z.number().nullable() });
    const strict = toStrictSchema(schema) as z.ZodObject<Record<string, z.ZodTypeAny>>;
    const shape = strict._def.shape() as Record<string, z.ZodTypeAny>;
    expect(shape.score.safeParse(null).success).toBe(true);
    expect(shape.score.safeParse(42).success).toBe(true);
  });

  it("handles ZodUnion — optional fields in each branch accept null", () => {
    const schema = z.union([
      z.object({ kind: z.literal("a"), value: z.string().optional() }),
      z.object({ kind: z.literal("b"), count: z.number().optional() }),
    ]);
    const strict = toStrictSchema(schema) as z.ZodUnion<[z.ZodTypeAny, z.ZodTypeAny]>;
    const [branchA, branchB] = strict.options as [
      z.ZodObject<Record<string, z.ZodTypeAny>>,
      z.ZodObject<Record<string, z.ZodTypeAny>>,
    ];
    expect(branchA._def.shape().value.safeParse(null).success).toBe(true);
    expect(branchB._def.shape().count.safeParse(null).success).toBe(true);
  });

  it("handles ZodRecord", () => {
    const schema = z.record(z.string().optional());
    const strict = toStrictSchema(schema);
    expect(strict.safeParse({ key: null }).success).toBe(true);
  });

  it("preserves ZodDefault values", () => {
    const schema = z.object({ active: z.boolean().default(true) });
    const strict = toStrictSchema(schema) as z.ZodObject<Record<string, z.ZodTypeAny>>;
    const shape = strict._def.shape() as Record<string, z.ZodTypeAny>;
    const parsed = shape.active.safeParse(undefined);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data).toBe(true);
  });
});
