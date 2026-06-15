import type {
  ElevenLabsApiErrorResponse,
  ElevenLabsTextToSpeechConvertRequest,
  ElevenLabsVoicesListParams,
  ElevenLabsVoicesListResponse,
} from "../types/elevenlabs";

const DEFAULT_BASE_URL = "https://api.elevenlabs.io";
const DEFAULT_API_VERSION = "v1";

interface ElevenLabsClientOptions {
  apiKey?: string;
  baseUrl?: string;
  apiVersion?: string;
}

function removeUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map(removeUndefined) as unknown as T;
  }

  if (value && typeof value === "object") {
    const cleanedEntries = Object.entries(value as Record<string, unknown>)
      .filter(([, entryValue]) => entryValue !== undefined)
      .map(([key, entryValue]) => [key, removeUndefined(entryValue)]);

    return Object.fromEntries(cleanedEntries) as T;
  }

  return value;
}

async function readError(response: Response) {
  const contentType = response.headers.get("content-type");
  if (contentType?.includes("application/json")) {
    const parsed = await response.json().catch(() => ({}) as unknown);
    const data =
      parsed && typeof parsed === "object"
        ? (parsed as Record<string, unknown>)
        : {};
    const nestedError =
      "error" in data &&
      data.error &&
      typeof data.error === "object" &&
      !Array.isArray(data.error)
        ? (data.error as Record<string, unknown>)
        : null;
    const nestedMessage =
      nestedError && typeof nestedError.message === "string"
        ? nestedError.message
        : null;
    const topLevelMessage =
      typeof data.message === "string" ? data.message : null;

    const message =
      nestedMessage ??
      topLevelMessage ??
      `ElevenLabs request failed with status ${response.status}`;

    const error = new Error(message) as Error & {
      status?: number;
      body?: unknown;
    };
    error.status = response.status;
    error.body = data as ElevenLabsApiErrorResponse;
    return error;
  }

  const text = await response.text().catch(() => "");
  const error = new Error(
    text || `ElevenLabs request failed with status ${response.status}`,
  ) as Error & { status?: number; body?: unknown };

  error.status = response.status;
  error.body = text;
  return error;
}

export class ElevenLabsSimulationClient {
  private readonly apiKey: string | undefined;
  private readonly baseUrl: string;
  private readonly apiVersion: string;

  constructor(options: ElevenLabsClientOptions = {}) {
    this.apiKey = process.env.ELEVENLABS_API_KEY;

    const providedBase = options.baseUrl ?? DEFAULT_BASE_URL;
    const trimmedBase = providedBase.replace(/\/+$/, "");
    const versionFromBase = trimmedBase.match(/\/(v\d+)(?:$|\/)/)?.[1];

    this.apiVersion =
      options.apiVersion ?? versionFromBase ?? DEFAULT_API_VERSION;
    this.baseUrl = versionFromBase
      ? trimmedBase.replace(new RegExp(`/${versionFromBase}$`), "")
      : trimmedBase;
  }

  private ensureApiKey() {
    if (!this.apiKey) {
      throw new Error(
        "ElevenLabs API key is missing. Set ELEVENLABS_API_KEY in environment variables.",
      );
    }
  }

  private buildUrl(path: string) {
    if (path.startsWith("http://") || path.startsWith("https://")) {
      return path;
    }

    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    if (
      normalizedPath.startsWith("/v1/") ||
      normalizedPath === "/v1" ||
      normalizedPath.startsWith("/v2/") ||
      normalizedPath === "/v2"
    ) {
      return `${this.baseUrl}${normalizedPath}`;
    }

    return `${this.baseUrl}/${this.apiVersion}${normalizedPath}`;
  }

  private async request(
    path: string,
    init: RequestInit = {},
    options: { skipDefaultContentType?: boolean } = {},
  ) {
    this.ensureApiKey();

    const headers = new Headers(init.headers ?? {});
    if (!headers.has("xi-api-key")) {
      headers.set("xi-api-key", this.apiKey as string);
    }

    if (!headers.has("accept")) {
      headers.set("accept", "application/json");
    }

    if (
      !options.skipDefaultContentType &&
      init.body &&
      !headers.has("content-type")
    ) {
      headers.set("content-type", "application/json");
    }

    const response = await fetch(this.buildUrl(path), {
      ...init,
      headers,
    });

    if (!response.ok) {
      throw await readError(response);
    }

    return response;
  }

  async convertTextToSpeech(
    voiceId: string,
    payload: ElevenLabsTextToSpeechConvertRequest,
  ) {
    const response = await this.request(
      `/text-to-speech/${encodeURIComponent(voiceId)}`,
      {
        method: "POST",
        headers: {
          accept: "application/octet-stream",
        },
        body: JSON.stringify(removeUndefined(payload)),
      },
    );

    return response.arrayBuffer();
  }

  async listVoices(params: ElevenLabsVoicesListParams = {}) {
    const searchParams = new URLSearchParams();

    if (typeof params.page_size === "number") {
      searchParams.set("page_size", params.page_size.toString());
    }

    const suffix = searchParams.toString();
    const path = suffix ? `/voices?${suffix}` : "/voices";
    const response = await this.request(path, {
      method: "GET",
    });

    return (await response.json()) as ElevenLabsVoicesListResponse;
  }
}
