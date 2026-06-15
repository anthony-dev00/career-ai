import {
  type ElevenLabsAgent,
  type ElevenLabsAgentSimulationRequest,
  type ElevenLabsAgentSimulationResult,
  type ElevenLabsAgentSimulationStreamChunk,
  type ElevenLabsCreateAgentRequest,
  type ElevenLabsCreateAgentResponse,
  type ElevenLabsCreateVoiceRequest,
  type ElevenLabsCreateVoiceResponse,
  type ElevenLabsSpeechToTextConvertRequest,
  type ElevenLabsSpeechToTextConvertResponse,
  type ElevenLabsSpeechToTextStreamChunk,
  type ElevenLabsTextToSpeechConvertRequest,
  type ElevenLabsTextToSpeechStreamRequest,
  type ElevenLabsTextToSpeechTimestampsChunk,
  type ElevenLabsVoice,
  type ElevenLabsVoiceDesignRequest,
  type ElevenLabsVoiceDesignResponse,
  type ElevenLabsVoicesSearchRequest,
  type ElevenLabsVoicesSearchResponse,
  type ElevenLabsVoicesListParams,
  type ElevenLabsVoicesListResponse,
  type ElevenLabsApiErrorResponse,
} from "@/types/simulations/elevenlabs";

const DEFAULT_BASE_URL = "https://api.elevenlabs.io";
const DEFAULT_API_VERSION = "v1";

export interface ElevenLabsRequestError extends Error {
  status?: number;
  body?: unknown;
}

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
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .map(([key, v]) => [key, removeUndefined(v)]);

    return Object.fromEntries(entries) as T;
  }

  return value;
}

function withResponseMetadata<T extends Error>(
  error: T,
  response: Response,
  body?: unknown,
): T & ElevenLabsRequestError {
  const enriched = error as T & ElevenLabsRequestError;
  enriched.status = response.status;
  if (body !== undefined) {
    enriched.body = body;
  }
  return enriched;
}

export function isElevenLabsRequestError(
  error: unknown,
): error is ElevenLabsRequestError {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof (error as ElevenLabsRequestError).status === "number"
  );
}

async function readError(response: Response): Promise<Error> {
  const contentType = response.headers.get("content-type");
  if (contentType?.includes("application/json")) {
    const data = (await response.json().catch(() => ({}))) as
      | ElevenLabsApiErrorResponse
      | Record<string, unknown>;

    const message =
      (data as ElevenLabsApiErrorResponse)?.error?.message ??
      (data as Record<string, unknown>)?.message ??
      `ElevenLabs request failed with status ${response.status}`;

    return withResponseMetadata(new Error(message), response, data);
  }

  const text = await response.text().catch(() => "");
  return withResponseMetadata(
    new Error(
      text || `ElevenLabs request failed with status ${response.status}`,
    ),
    response,
    text,
  );
}

/**
 * Lightweight ElevenLabs API helper used by simulation generators.
 * Wraps the REST endpoints for Text-to-Speech, Speech-to-Text, voice operations, and conversational agents.
 */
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

  private ensureApiKey(): void {
    if (!this.apiKey) {
      throw new Error(
        "ElevenLabs API key is missing. Set ELEVENLABS_API_KEY in environment variables.",
      );
    }
  }

  private buildUrl(path: string): string {
    if (path.startsWith("http://") || path.startsWith("https://")) {
      return path;
    }

    const normalizedPath = path.startsWith("/") ? path : `/${path}`;

    if (
      normalizedPath.startsWith("/v1/") ||
      normalizedPath === "/v1" ||
      normalizedPath.startsWith("/v2/") ||
      normalizedPath === "/v2" ||
      normalizedPath.startsWith("/v3/")
    ) {
      return `${this.baseUrl}${normalizedPath}`;
    }

    return `${this.baseUrl}/${this.apiVersion}${normalizedPath}`;
  }

  private async request(
    path: string,
    init: RequestInit = {},
    {
      skipDefaultContentType = false,
    }: { skipDefaultContentType?: boolean } = {},
  ): Promise<Response> {
    this.ensureApiKey();

    const headers = new Headers(init.headers ?? {});

    if (!headers.has("xi-api-key")) {
      headers.set("xi-api-key", this.apiKey as string);
    }

    if (!headers.has("accept")) {
      headers.set("accept", "application/json");
    }

    if (!skipDefaultContentType && init.body && !headers.has("content-type")) {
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
  ): Promise<ArrayBuffer> {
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

  async streamTextToSpeech(
    voiceId: string,
    payload: ElevenLabsTextToSpeechStreamRequest,
  ): Promise<ReadableStream<Uint8Array>> {
    const response = await this.request(
      `/text-to-speech/${encodeURIComponent(voiceId)}/stream`,
      {
        method: "POST",
        headers: {
          accept: "application/octet-stream",
        },
        body: JSON.stringify(removeUndefined(payload)),
      },
    );

    if (!response.body) {
      throw new Error("Streaming TTS response has no body stream.");
    }

    return response.body;
  }

  async *streamTextToSpeechWithTimestamps(
    voiceId: string,
    payload: ElevenLabsTextToSpeechStreamRequest,
  ): AsyncIterable<ElevenLabsTextToSpeechTimestampsChunk> {
    const response = await this.request(
      `/text-to-speech/${encodeURIComponent(voiceId)}/stream-with-timestamps`,
      {
        method: "POST",
        body: JSON.stringify(removeUndefined(payload)),
      },
    );

    if (!response.body) {
      throw new Error("Timestamp stream response is empty.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const chunk = JSON.parse(
            trimmed,
          ) as ElevenLabsTextToSpeechTimestampsChunk;
          yield chunk;
        } catch {
          // Ignore malformed chunks and continue parsing.
        }
      }
    }

    if (buffer.trim()) {
      try {
        const chunk = JSON.parse(
          buffer.trim(),
        ) as ElevenLabsTextToSpeechTimestampsChunk;
        yield chunk;
      } catch {
        // Final chunk failed to parse; ignore.
      }
    }
  }

  private buildSpeechToTextFormData(
    payload: ElevenLabsSpeechToTextConvertRequest,
  ): FormData {
    const form = new FormData();
    const {
      file,
      file_mime_type,
      cloud_storage_url,
      model_id,
      diarize,
      maximum_speakers,
      language_code,
      tag_audio_events,
      transcribe_verbatim,
      enable_logging,
      use_multi_channel,
      webhook_url,
      webhook_metadata,
    } = payload;

    if (!file && !cloud_storage_url) {
      throw new Error(
        "Speech-to-text requests require either file or cloud_storage_url.",
      );
    }

    if (file) {
      if (file instanceof Blob || file instanceof File) {
        form.append("file", file);
      } else if (typeof Buffer !== "undefined" && Buffer.isBuffer(file)) {
        const arrayBuffer = file.buffer.slice(
          file.byteOffset,
          file.byteOffset + file.byteLength,
        ) as ArrayBuffer;
        const blob = new Blob([arrayBuffer], {
          type: file_mime_type ?? "application/octet-stream",
        });
        form.append("file", blob, "audio");
      } else if (file instanceof ArrayBuffer) {
        const blob = new Blob([file], {
          type: file_mime_type ?? "application/octet-stream",
        });
        form.append("file", blob, "audio");
      } else if (file instanceof Uint8Array) {
        const arrayBuffer = file.buffer.slice(
          file.byteOffset,
          file.byteOffset + file.byteLength,
        ) as ArrayBuffer;
        const blob = new Blob([arrayBuffer], {
          type: file_mime_type ?? "application/octet-stream",
        });
        form.append("file", blob, "audio");
      } else {
        throw new Error("Unsupported file type passed to speech-to-text.");
      }
    }

    if (cloud_storage_url) {
      form.append("cloud_storage_url", cloud_storage_url);
    }

    form.append("model_id", model_id);

    if (diarize !== undefined) form.append("diarize", String(diarize));
    if (maximum_speakers !== undefined) {
      form.append("maximum_speakers", String(maximum_speakers));
    }
    if (language_code !== undefined) {
      form.append("language_code", language_code === null ? "" : language_code);
    }
    if (tag_audio_events !== undefined) {
      form.append("tag_audio_events", String(tag_audio_events));
    }
    if (transcribe_verbatim !== undefined) {
      form.append("transcribe_verbatim", String(transcribe_verbatim));
    }
    if (enable_logging !== undefined) {
      form.append("enable_logging", String(enable_logging));
    }
    if (use_multi_channel !== undefined) {
      form.append("use_multi_channel", String(use_multi_channel));
    }
    if (webhook_url) form.append("webhook_url", webhook_url);
    if (webhook_metadata) {
      form.append("webhook_metadata", JSON.stringify(webhook_metadata));
    }

    return form;
  }

  async convertSpeechToText(
    payload: ElevenLabsSpeechToTextConvertRequest,
  ): Promise<ElevenLabsSpeechToTextConvertResponse> {
    const formData = this.buildSpeechToTextFormData(payload);
    const response = await this.request(
      "/speech-to-text",
      {
        method: "POST",
        body: formData,
      },
      { skipDefaultContentType: true },
    );

    const data = (await response.json()) as Record<string, unknown>;

    return {
      text: typeof data.text === "string" ? data.text : "",
      language: typeof data.language === "string" ? data.language : undefined,
      duration:
        typeof data.duration === "number"
          ? (data.duration as number)
          : undefined,
      words: Array.isArray(data.words)
        ? (data.words as ElevenLabsSpeechToTextConvertResponse["words"])
        : undefined,
      segments: Array.isArray(data.segments)
        ? (data.segments as ElevenLabsSpeechToTextConvertResponse["segments"])
        : undefined,
      audio_events: Array.isArray(data.audio_events)
        ? (data.audio_events as ElevenLabsSpeechToTextConvertResponse["audio_events"])
        : undefined,
      transcription_id:
        typeof data.transcription_id === "string"
          ? (data.transcription_id as string)
          : undefined,
      raw_response: data,
    };
  }

  async *streamSpeechToText(
    payload: ElevenLabsSpeechToTextConvertRequest,
  ): AsyncIterable<ElevenLabsSpeechToTextStreamChunk> {
    const formData = this.buildSpeechToTextFormData(payload);
    const response = await this.request(
      "/speech-to-text/stream",
      {
        method: "POST",
        body: formData,
      },
      { skipDefaultContentType: true },
    );

    if (!response.body) {
      throw new Error("Speech-to-text stream response is empty.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const raw of lines) {
        const trimmed = raw.trim();
        if (!trimmed) continue;

        try {
          const chunk = JSON.parse(
            trimmed,
          ) as ElevenLabsSpeechToTextStreamChunk;
          yield chunk;
        } catch {
          // Ignore invalid chunk.
        }
      }
    }

    const finalChunk = buffer.trim();
    if (finalChunk) {
      try {
        const chunk = JSON.parse(
          finalChunk,
        ) as ElevenLabsSpeechToTextStreamChunk;
        yield chunk;
      } catch {
        // swallow parse error
      }
    }
  }

  async searchVoices(
    payload: ElevenLabsVoicesSearchRequest,
  ): Promise<ElevenLabsVoicesSearchResponse> {
    const response = await this.request("/voices/search", {
      method: "POST",
      body: JSON.stringify(removeUndefined(payload)),
    });

    const data = (await response.json()) as ElevenLabsVoicesSearchResponse;
    return {
      voices: data.voices ?? [],
      next_page_token: data.next_page_token ?? undefined,
      total_count: data.total_count,
    };
  }

  async listVoices(
    params: ElevenLabsVoicesListParams = {},
  ): Promise<ElevenLabsVoicesListResponse> {
    const buildPath = (basePath: string) => {
      const url = new URL(this.buildUrl(basePath));

      if (params.next_page_token) {
        url.searchParams.set("next_page_token", params.next_page_token);
      }
      if (typeof params.page_size === "number") {
        url.searchParams.set("page_size", String(params.page_size));
      }
      if (params.search) {
        url.searchParams.set("search", params.search);
      }
      if (params.sort) {
        url.searchParams.set("sort", params.sort);
      }
      if (params.sort_direction) {
        url.searchParams.set("sort_direction", params.sort_direction);
      }
      if (params.voice_type) {
        url.searchParams.set("voice_type", params.voice_type);
      }
      if (params.category) {
        url.searchParams.set("category", params.category);
      }
      if (params.fine_tuning_state) {
        url.searchParams.set("fine_tuning_state", params.fine_tuning_state);
      }
      if (params.collection_id) {
        url.searchParams.set("collection_id", params.collection_id);
      }
      if (typeof params.include_total_count === "boolean") {
        url.searchParams.set(
          "include_total_count",
          String(params.include_total_count),
        );
      }
      if (typeof params.show_legacy === "boolean") {
        url.searchParams.set("show_legacy", String(params.show_legacy));
      }
      if (params.voice_ids?.length) {
        for (const id of params.voice_ids) {
          if (id) {
            url.searchParams.append("voice_ids", id);
          }
        }
      }

      return `${url.pathname}${url.search}`;
    };

    const attempt = async (path: string) => {
      const response = await this.request(path, { method: "GET" });
      const payload = (await response.json()) as ElevenLabsVoicesListResponse;
      return {
        voices: payload.voices ?? [],
        has_more: payload.has_more ?? false,
        total_count: payload.total_count,
        next_page_token: payload.next_page_token ?? null,
      } satisfies ElevenLabsVoicesListResponse;
    };

    const primaryPath = buildPath("/v2/voices");
    try {
      return await attempt(primaryPath);
    } catch (error) {
      if (isElevenLabsRequestError(error) && error.status === 404) {
        const fallbackPath = buildPath("/voices");
        return await attempt(fallbackPath);
      }
      throw error;
    }
  }

  async getVoice(voiceId: string): Promise<ElevenLabsVoice> {
    const response = await this.request(
      `/voices/${encodeURIComponent(voiceId)}`,
    );
    const raw = await response.json();

    if (raw && typeof raw === "object" && "voice" in raw) {
      const voice = (raw as { voice?: ElevenLabsVoice }).voice;
      if (voice) return voice;
    }

    return raw as ElevenLabsVoice;
  }

  async designVoice(
    payload: ElevenLabsVoiceDesignRequest,
  ): Promise<ElevenLabsVoiceDesignResponse> {
    const response = await this.request("/text-to-voice/design", {
      method: "POST",
      body: JSON.stringify(removeUndefined(payload)),
    });

    const data = (await response.json()) as ElevenLabsVoiceDesignResponse;
    return data;
  }

  async createVoiceFromPreview(
    payload: ElevenLabsCreateVoiceRequest,
  ): Promise<ElevenLabsCreateVoiceResponse> {
    const response = await this.request("/text-to-voice", {
      method: "POST",
      body: JSON.stringify(removeUndefined(payload)),
    });

    const data = (await response.json()) as ElevenLabsCreateVoiceResponse;
    return data;
  }

  async createAgent(
    payload: ElevenLabsCreateAgentRequest,
  ): Promise<ElevenLabsCreateAgentResponse> {
    const response = await this.request("/agents/create", {
      method: "POST",
      body: JSON.stringify(removeUndefined(payload)),
    });

    const data = (await response.json()) as ElevenLabsCreateAgentResponse;
    return data;
  }

  async updateAgent(
    agentId: string,
    payload: ElevenLabsCreateAgentRequest,
  ): Promise<ElevenLabsAgent> {
    const response = await this.request("/agents/update", {
      method: "POST",
      body: JSON.stringify(
        removeUndefined({
          agent_id: agentId,
          ...payload,
        }),
      ),
    });

    const data = (await response.json()) as
      | { agent: ElevenLabsAgent }
      | ElevenLabsAgent;
    return "agent" in data ? data.agent : data;
  }

  async getAgent(agentId: string): Promise<ElevenLabsAgent> {
    const response = await this.request(
      `/agents/get?agent_id=${encodeURIComponent(agentId)}`,
    );
    const data = (await response.json()) as
      | { agent: ElevenLabsAgent }
      | ElevenLabsAgent;
    return "agent" in data ? data.agent : data;
  }

  async simulateAgentConversation(
    agentId: string,
    payload: ElevenLabsAgentSimulationRequest,
  ): Promise<ElevenLabsAgentSimulationResult> {
    const response = await this.request(
      `/agents/${encodeURIComponent(agentId)}/simulate-conversation`,
      {
        method: "POST",
        body: JSON.stringify(removeUndefined(payload)),
      },
    );

    return (await response.json()) as ElevenLabsAgentSimulationResult;
  }

  async *simulateAgentConversationStream(
    agentId: string,
    payload: ElevenLabsAgentSimulationRequest,
  ): AsyncIterable<ElevenLabsAgentSimulationStreamChunk> {
    const response = await this.request(
      `/agents/${encodeURIComponent(agentId)}/simulate-conversation-stream`,
      {
        method: "POST",
        body: JSON.stringify(removeUndefined(payload)),
      },
    );

    if (!response.body) {
      throw new Error("Agent simulation stream response is empty.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const raw of lines) {
        const trimmed = raw.trim();
        if (!trimmed) continue;

        try {
          const chunk = JSON.parse(
            trimmed,
          ) as ElevenLabsAgentSimulationStreamChunk;
          yield chunk;
        } catch {
          // continue processing
        }
      }
    }

    const final = buffer.trim();
    if (final) {
      try {
        const chunk = JSON.parse(final) as ElevenLabsAgentSimulationStreamChunk;
        yield chunk;
      } catch {
        // ignore final parse error
      }
    }
  }
}
