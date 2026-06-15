"use server";

import { NextResponse } from "next/server";
import { z } from "zod";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { getUser } from "@/utils/auth";
import type {
  NotificationPreferences,
  UserSettings,
} from "@/types/settings";

const emptyNotificationPreferences: NotificationPreferences = {
  email: {
    sessionReminders: true,
    weeklySummary: true,
    productUpdates: false,
  },
  push: {
    sessionReminders: false,
    progressUpdates: true,
  },
};

const notificationPreferencesSchema = z
  .object({
    email: z.object({
      sessionReminders: z.boolean(),
      weeklySummary: z.boolean(),
      productUpdates: z.boolean(),
    }),
    push: z.object({
      sessionReminders: z.boolean(),
      progressUpdates: z.boolean(),
    }),
  })
  .partial({
    email: true,
    push: true,
  })
  .transform((val) => ({
    email: { ...emptyNotificationPreferences.email, ...(val.email ?? {}) },
    push: { ...emptyNotificationPreferences.push, ...(val.push ?? {}) },
  }));

const optionalTrimmedString = (
  max: number,
  min = 0,
  minMessage?: string
) =>
  z
    .union([
      z
        .string()
        .trim()
        .min(min, minMessage ?? `Must be at least ${min} characters`)
        .max(max, `Must be ${max} characters or fewer`),
      z.literal("").transform(() => null),
      z.null(),
    ])
    .nullable();

const optionalUrlString = z
  .union([
    z.string().trim().url("Must be a valid URL"),
    z.literal("").transform(() => null),
    z.null(),
  ])
  .nullable();

const updateSettingsSchema = z.object({
  name: optionalTrimmedString(120, 1, "Name is required"),
  phone: optionalTrimmedString(50),
  location: optionalTrimmedString(120),
  website: optionalUrlString,
  linkedinUrl: optionalUrlString,
  currentRole: optionalTrimmedString(120),
  currentCompany: optionalTrimmedString(120),
  bio: optionalTrimmedString(1000),
  timezone: optionalTrimmedString(64),
  notificationPreferences: notificationPreferencesSchema.nullable(),
});

type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;

const normalizeValue = <T>(value: T | null | undefined) =>
  typeof value === "undefined" ? undefined : value;

export async function GET() {
  try {
    const { userId } = await getUser();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        name: true,
        email: true,
        image: true,
        profile: {
          select: {
            phone: true,
            location: true,
            website: true,
            linkedinUrl: true,
            currentRole: true,
            currentCompany: true,
            bio: true,
            timezone: true,
            notificationPreferences: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404 }
      );
    }

    const profile = user.profile;
    const storedNotificationPreferences =
      (profile?.notificationPreferences as NotificationPreferences | null | undefined) ??
      null;

    const notificationPreferences: NotificationPreferences = {
      email: {
        ...emptyNotificationPreferences.email,
        ...(storedNotificationPreferences?.email ?? {}),
      },
      push: {
        ...emptyNotificationPreferences.push,
        ...(storedNotificationPreferences?.push ?? {}),
      },
    };

    const responseBody: UserSettings = {
      name: user.name ?? "",
      email: user.email ?? "",
      image: user.image ?? null,
      phone: profile?.phone ?? "",
      location: profile?.location ?? "",
      website: profile?.website ?? "",
      linkedinUrl: profile?.linkedinUrl ?? "",
      currentRole: profile?.currentRole ?? "",
      currentCompany: profile?.currentCompany ?? "",
      bio: profile?.bio ?? "",
      timezone: profile?.timezone ?? "",
      notificationPreferences,
    };

    return NextResponse.json(responseBody);
  } catch (error) {
    logger.error({ error: String(error) }, "Failed to load user settings");
    return NextResponse.json(
      { error: "Failed to load settings" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const { userId } = await getUser();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const result = updateSettingsSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: result.error.issues.map((issue) => ({
            message: issue.message,
            path: issue.path,
          })),
        },
        { status: 400 }
      );
    }

    const data: UpdateSettingsInput = result.data;

    if (typeof data.name !== "undefined") {
      await prisma.user.update({
        where: { id: userId },
        data: { name: data.name && data.name.length > 0 ? data.name : null },
      });
    }

    const profileUpdate = {
      phone: normalizeValue(data.phone),
      location: normalizeValue(data.location),
      website: normalizeValue(data.website),
      linkedinUrl: normalizeValue(data.linkedinUrl),
      currentRole: normalizeValue(data.currentRole),
      currentCompany: normalizeValue(data.currentCompany),
      bio: normalizeValue(data.bio),
      timezone: normalizeValue(data.timezone),
      notificationPreferences: data.notificationPreferences
        ? {
            email: {
              ...emptyNotificationPreferences.email,
              ...data.notificationPreferences.email,
            },
            push: {
              ...emptyNotificationPreferences.push,
              ...data.notificationPreferences.push,
            },
          }
        : undefined,
    };

    await prisma.userProfile.upsert({
      where: { userId },
      create: {
        userId,
        ...profileUpdate,
      },
      update: profileUpdate,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error({ error: String(error) }, "Failed to update user settings");
    return NextResponse.json(
      { error: "Failed to update settings" },
      { status: 500 }
    );
  }
}
