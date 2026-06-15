import { SCRIPT_URL_LIMIT } from "@/lib/curriculum/constants";
import type { ToolActivityConfig } from "@/lib/curriculum/types";
import { safeReturnTo } from "@/lib/utils";

type SearchParamsLike = {
  get(name: string): string | null;
};

export interface SpeechLessonContext {
  script: string | null;
  careerCluster: string | null;
  role: string | null;
}

export interface SpeechLaunchLessonContext extends SpeechLessonContext {
  fromLesson: boolean;
  curriculumClassId: string | null;
  curriculumLessonId: string | null;
  returnTo: string | null;
}

export interface SpeechLessonLaunchPayload {
  params: URLSearchParams;
  storedScript: string | null;
}

function toBase64(value: string): string {
  if (typeof window !== "undefined" && typeof window.btoa === "function") {
    const bytes = new TextEncoder().encode(value);
    let binary = "";
    bytes.forEach((byte) => {
      binary += String.fromCharCode(byte);
    });
    return window.btoa(binary);
  }

  return Buffer.from(value, "utf8").toString("base64");
}

function fromBase64(value: string): string {
  if (typeof window !== "undefined" && typeof window.atob === "function") {
    const binary = window.atob(value);
    const bytes = Uint8Array.from(binary, (char) => char.codePointAt(0) ?? 0);
    return new TextDecoder().decode(bytes);
  }

  return Buffer.from(value, "base64").toString("utf8");
}

function readString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

export function encodeToolLaunchContext(context: SpeechLessonContext): string {
  return toBase64(JSON.stringify(context));
}

export function decodeToolLaunchContext(
  encoded: string | null,
): Partial<SpeechLessonContext> | null {
  if (!encoded) return null;

  try {
    const parsed = JSON.parse(fromBase64(encoded)) as Record<string, unknown>;

    return {
      script: readString(parsed.script),
      careerCluster:
        readString(parsed.careerCluster) ?? readString(parsed.cluster),
      role:
        readString(parsed.role) ??
        readString(parsed.jobRole) ??
        readString(parsed.job),
    };
  } catch {
    return null;
  }
}

export function parseSpeechLaunchLessonContext(
  searchParams: SearchParamsLike,
): SpeechLaunchLessonContext {
  const curriculumClassId = readString(searchParams.get("curriculumClassId"));
  const curriculumLessonId = readString(searchParams.get("curriculumLessonId"));
  const fromLessonParam = searchParams.get("fromLesson");
  const decodedContext = decodeToolLaunchContext(searchParams.get("context"));

  return {
    fromLesson:
      fromLessonParam === "true" ||
      fromLessonParam === "1" ||
      searchParams.get("curriculum") === "true" ||
      Boolean(curriculumClassId && curriculumLessonId),
    curriculumClassId,
    curriculumLessonId,
    returnTo: safeReturnTo(readString(searchParams.get("returnTo"))),
    script:
      decodedContext?.script ?? readString(searchParams.get("script")) ?? null,
    careerCluster:
      decodedContext?.careerCluster ??
      readString(searchParams.get("careerCluster")) ??
      readString(searchParams.get("cluster")) ??
      null,
    role:
      decodedContext?.role ??
      readString(searchParams.get("role")) ??
      readString(searchParams.get("job")) ??
      null,
  };
}

export function appendLessonLaunchParams(
  params: URLSearchParams,
  launch: Pick<
    SpeechLaunchLessonContext,
    "fromLesson" | "curriculumClassId" | "curriculumLessonId" | "returnTo"
  >,
): URLSearchParams {
  if (launch.fromLesson) params.set("fromLesson", "true");
  if (launch.curriculumClassId) {
    params.set("curriculumClassId", launch.curriculumClassId);
  }
  if (launch.curriculumLessonId) {
    params.set("curriculumLessonId", launch.curriculumLessonId);
  }
  if (launch.returnTo) params.set("returnTo", launch.returnTo);
  return params;
}

export function buildSpeechLessonLaunchPayload(
  config: ToolActivityConfig,
  options: {
    classId: string;
    lessonId: string;
    returnTo: string;
  },
): SpeechLessonLaunchPayload {
  const params = appendLessonLaunchParams(new URLSearchParams(), {
    fromLesson: true,
    curriculumClassId: options.classId,
    curriculumLessonId: options.lessonId,
    returnTo: options.returnTo,
  });

  const script = config.script ?? config.additionalParams?.script ?? null;
  const storedScript =
    script && script.length > SCRIPT_URL_LIMIT ? script : null;

  params.set(
    "context",
    encodeToolLaunchContext({
      script: storedScript ? null : script,
      careerCluster: config.careerCluster ?? null,
      role: config.jobRole ?? null,
    }),
  );

  if (config.additionalParams) {
    Object.entries(config.additionalParams).forEach(([key, value]) => {
      if (key === "script") return;
      params.set(key, value);
    });
  }

  return { params, storedScript };
}
