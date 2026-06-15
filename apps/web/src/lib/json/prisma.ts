import { Prisma } from "@thorneai/db";

export function toNullableJsonValue(
  value: unknown,
): Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput | undefined {
  if (value === undefined) {
    return undefined;
  }

  const normalized = JSON.parse(
    JSON.stringify(value ?? null),
  ) as Prisma.InputJsonValue | null;

  return normalized === null ? Prisma.JsonNull : normalized;
}

export const toNullablePrismaJsonValue = toNullableJsonValue;

export function toPrismaJsonValue(
  value: unknown,
): Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput {
  return toNullablePrismaJsonValue(value) ?? Prisma.JsonNull;
}
