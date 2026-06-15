import { logger } from "@/lib/logger";
import {
  ElevenLabsSimulationClient,
  isElevenLabsRequestError,
} from "@/lib/elevenlabs";
import {
  DEFAULT_TTS_MODEL,
  buildVoicePriorityList,
} from "@/lib/simulation/tools/voices";
import { wrapProviderError } from "@/lib/server/provider-errors";

const elevenLabsClient = new ElevenLabsSimulationClient();

interface SynthesizeParams {
  text: string;
  preferredVoiceId?: string | null;
  preferredModelId?: string | null;
}

const FALLBACK_TTS_MODELS = [
  "eleven_turbo_v2",
  "eleven_multilingual_v2",
  "eleven_monolingual_v1",
];

function buildModelPriorityList(preferred?: string | null) {
  const candidates = [
    preferred,
    DEFAULT_TTS_MODEL,
    ...FALLBACK_TTS_MODELS,
  ].filter((value): value is string => Boolean(value && value.trim()));

  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const model of candidates) {
    if (!seen.has(model)) {
      seen.add(model);
      ordered.push(model);
    }
  }
  return ordered;
}

export async function synthesizeAgentSpeech({
  text,
  preferredVoiceId,
  preferredModelId,
}: SynthesizeParams): Promise<{ buffer: Buffer; voiceId: string | null }> {
  const voicePriority = await buildVoicePriorityList(preferredVoiceId);
  const modelPriority = buildModelPriorityList(preferredModelId);

  if (!voicePriority.length) {
    throw new Error("No ElevenLabs voice configured for agent speech.");
  }

  let lastError: unknown = null;

  for (const modelId of modelPriority) {
    let voiceFailed = false;
    for (const candidate of voicePriority) {
      try {
        const arrayBuffer = await elevenLabsClient.convertTextToSpeech(candidate, {
          text,
          model_id: modelId,
          voice_settings: {
            stability: 0.25,
            similarity_boost: 0.7,
          },
        });

        return {
          buffer: Buffer.from(arrayBuffer),
          voiceId: candidate,
        };
      } catch (error) {
        lastError = error;

        if (isElevenLabsRequestError(error)) {
          if (error.status === 404) {
            logger.warn({ voice: candidate }, "[Simulation][speech] Voice returned 404; attempting fallback voice");
            continue;
          }

          if (error.status === 400) {
            const rawBody =
              typeof error.body === "object" && error.body !== null
                ? (error.body as Record<string, unknown>)
                : undefined;
            const bodyMessage =
              (rawBody?.error &&
                typeof rawBody.error === "object" &&
                rawBody.error !== null &&
                "message" in rawBody.error &&
                typeof rawBody.error.message === "string" &&
                rawBody.error.message) ||
              (typeof rawBody?.message === "string"
                ? rawBody.message
                : rawBody
                  ? JSON.stringify(rawBody).slice(0, 200)
                  : undefined);
            logger.warn({ modelId, body: bodyMessage }, "[Simulation][speech] Model rejected request; trying next model");
            voiceFailed = true;
            break;
          }

          throw wrapProviderError(error, {
            service: "ElevenLabs",
            fallbackMessage: "ElevenLabs text-to-speech failed.",
            rateLimitMessage:
              "ElevenLabs is rate-limited right now. Please retry shortly.",
            authMessage: "ElevenLabs authentication failed. Please check credentials.",
          });
        }

        throw error instanceof Error
          ? error
          : new Error("Unable to synthesize agent speech.");
      }
    }

    if (voiceFailed) {
      continue;
    }
  }

  if (lastError instanceof Error) {
    throw lastError;
  }

  throw new Error("Unable to synthesize agent speech with available voices.");
}
