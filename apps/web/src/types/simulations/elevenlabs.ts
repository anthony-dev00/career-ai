/**
 * ElevenLabs API typing aligned with the published REST docs:
 * https://elevenlabs.io/docs
 */

export type ElevenLabsLatencyMode = 0 | 1 | 2 | 3 | 4;
export type ElevenLabsStreamingLatency = 0 | 1 | 2 | 3 | 4;

export interface ElevenLabsVoiceSettings {
  /**
   * Stability value between 0 and 1. Higher values keep tone consistent.
   */
  stability?: number;
  /**
   * Similarity boost between 0 and 1. Higher values keep the generated voice closer to the reference.
   */
  similarity_boost?: number;
  /**
   * Style value between 0 and 1. Larger values allow more expressive delivery.
   */
  style?: number;
  /**
   * Enables speaker boost to increase presence in generated audio.
   */
  use_speaker_boost?: boolean;
  /**
   * Playback speed multiplier (0.5–2.0). If omitted, defaults to model baseline.
   */
  speed?: number;
  /**
   * Controls perceived clarity (0–1) when supported by the selected model.
   */
  clarity?: number;
  /**
   * Optional quality hint for models that support tiered fidelity.
   */
  quality?: "low" | "medium" | "high" | "highest";
}

export interface ElevenLabsTextToSpeechBaseRequest {
  /**
   * Primary text payload. Required unless `text_input` is supplied.
   */
  text?: string;
  /**
   * Structured text input accepted by the streaming endpoints.
   * Either a string or array of content fragments in API format.
   */
  text_input?:
    | string
    | Array<
        | string
        | {
            text: string;
            /**
             * Optional voice markup payload for multi-voice directives.
             */
            voice?: string;
          }
      >;
  /**
   * TTS model identifier (e.g. eleven_multilingual_v2, eleven_flash_v2_5).
   */
  model_id?: string;
  /**
   * Voice generation overrides.
   */
  voice_settings?: ElevenLabsVoiceSettings | null;
  /**
   * Audio format specifier (e.g. mp3_44100_128, pcm_16000, opus_48000_64).
   */
  output_format?:
    | "mp3_44100_128"
    | "mp3_44100_192"
    | "mp3_44100_64"
    | "mp3_44100_32"
    | "mp3_22050_32"
    | "pcm_22050"
    | "pcm_16000"
    | "pcm_8000"
    | "ulaw_8000"
    | "alaw_8000"
    | "opus_48000_32"
    | "opus_48000_64"
    | "opus_48000_96"
    | "opus_48000_128"
    | "opus_48000_192";
  /**
   * Controls overall latency profile (0 = default, higher reduces delay).
   */
  latency_mode?: ElevenLabsLatencyMode;
  /**
   * Optimisation hint for low-latency streaming (0–4).
   */
  optimize_streaming_latency?: ElevenLabsStreamingLatency;
  /**
   * Collection of previous request IDs to preserve cadence across batches.
   */
  previous_request_ids?: string[];
  /**
   * Apply ElevenLabs smart text normalisation.
   */
  apply_text_normalization?: boolean | null;
  /**
   * Enable model-specific pronunciation normalisation (e.g. Japanese).
   */
  apply_language_text_normalization?: boolean | null;
  /**
   * Optional deterministic seed for repeatable generation.
   */
  seed?: number;
  /**
   * When true, omits text-normalisation side effects and keeps verbatim speech.
   */
  enable_logging?: boolean;
  /**
   * Attach arbitrary metadata that is echoed in webhook callbacks.
   */
  webhook_metadata?: Record<string, unknown>;
}

export interface ElevenLabsTextToSpeechConvertRequest
  extends ElevenLabsTextToSpeechBaseRequest {
  text: string;
}

export interface ElevenLabsTextToSpeechStreamRequest
  extends ElevenLabsTextToSpeechBaseRequest {
  /**
   * Text payload is required for streaming if `text_input` is omitted.
   */
  text?: string;
}

export interface ElevenLabsTextToSpeechTimestampsChunk {
  /**
   * Base64 encoded audio chunk.
   */
  audio: string;
  /**
   * ISO-8601 string or numeric seconds representing the chunk start time.
   */
  timestamp?: string | number;
  /**
   * Word- or character-level timing data when enabled.
   */
  alignment?: Array<{
    text: string;
    start: number;
    end: number;
  }>;
}

export interface ElevenLabsSpeechToTextConvertRequest {
  /**
   * Audio file contents to transcribe. Provide either `file` or `cloud_storage_url`.
   */
  file?:
    | Blob
    | File
    | ArrayBuffer
    | Uint8Array
    | Buffer;
  /**
   * Explicit MIME type to apply when `file` is supplied as a Buffer/ArrayBuffer.
   */
  file_mime_type?: string;
  /**
   * Public cloud storage URL pointing to the media to transcribe.
   */
  cloud_storage_url?: string;
  /**
   * Speech-to-text model identifier (e.g. scribe_v1 or scribe_v1_experimental).
   */
  model_id: string;
  /**
   * When true, annotate speakers in the transcription output.
   */
  diarize?: boolean;
  /**
   * Maximum number of speakers to diarize when diarization is enabled.
   */
  maximum_speakers?: number;
  /**
   * ISO language code. Null allows auto-detection.
   */
  language_code?: string | null;
  /**
   * When true, tag non-speech audio events such as laughter or applause.
   */
  tag_audio_events?: boolean;
  /**
   * Provides raw transcript without filler removal when true.
   */
  transcribe_verbatim?: boolean;
  /**
   * Enables detailed logging in ElevenLabs console.
   */
  enable_logging?: boolean;
  /**
   * Opt-in multi-channel transcription support.
   */
  use_multi_channel?: boolean;
  /**
   * Optional webhook for asynchronous delivery.
   */
  webhook_url?: string;
  /**
   * Metadata returned alongside webhook events.
   */
  webhook_metadata?: Record<string, unknown>;
}

export interface ElevenLabsSpeechToTextWord {
  word: string;
  start: number;
  end: number;
  speaker?: string | number;
}

export interface ElevenLabsSpeechToTextSegment {
  text: string;
  start: number;
  end: number;
  speaker?: string | number;
}

export interface ElevenLabsSpeechToTextAudioEvent {
  type: "laughter" | "applause" | "music" | "noise" | string;
  /**
   * Start timestamp in seconds.
   */
  start: number;
  /**
   * End timestamp in seconds.
   */
  end: number;
}

export interface ElevenLabsSpeechToTextConvertResponse {
  /**
   * Full transcript text.
   */
  text: string;
  /**
   * Detected language (ISO code).
   */
  language?: string;
  /**
   * Duration of source media in seconds.
   */
  duration?: number;
  /**
   * Word-level timing data.
   */
  words?: ElevenLabsSpeechToTextWord[];
  /**
   * Annotated segments with optional speaker labels.
   */
  segments?: ElevenLabsSpeechToTextSegment[];
  /**
   * Non-speech audio events when requested.
   */
  audio_events?: ElevenLabsSpeechToTextAudioEvent[];
  /**
   * Identifier for retrieving the transcript later.
   */
  transcription_id?: string;
  /**
   * Raw response passthrough for undocumented fields.
   */
  raw_response?: Record<string, unknown>;
}

export interface ElevenLabsSpeechToTextStreamChunk {
  /**
   * Partial transcript text chunk.
   */
  text: string;
  /**
   * True when this chunk represents the final completion.
   */
  is_final?: boolean;
  /**
   * Optional intermediate confidence score.
   */
  confidence?: number;
  /**
   * Words included in this chunk.
   */
  words?: ElevenLabsSpeechToTextWord[];
}

export interface ElevenLabsVoice {
  voice_id: string;
  name: string;
  category?: string;
  description?: string | null;
  accent?: string | null;
  gender?: "male" | "female" | "neutral" | string | null;
  age?: "young" | "middle aged" | "old" | string | null;
  /**
   * HTTP URL pointing to a preview sample for the voice.
   */
  preview_url?: string | null;
  /**
   * Optional custom labels configured on the voice.
   */
  labels?: Record<string, string>;
  /**
   * Credit multiplier when different from default.
   */
  rate?: number | null;
  /**
   * Additional properties returned by the API.
   */
  [key: string]: unknown;
}

export interface ElevenLabsVoicesSearchRequest {
  search?: string;
  page_size?: number;
  next_page_token?: string;
  sort?: "trending" | "latest" | "most_users" | "character_usage";
  sort_direction?: "asc" | "desc";
  language?: string;
  accent?: string;
  category?:
    | "Narrative & Story"
    | "Conversational"
    | "Characters & Animation"
    | "Social Media"
    | "Entertainment & TV"
    | "Advertisement"
    | "Informative & Educational"
    | string;
  gender?: "Male" | "Female" | "Neutral" | string;
  age?: "Young" | "Middle Aged" | "Old" | string;
  collection_id?: string;
  include_total_count?: boolean;
  quality?: "Any" | "High-Quality";
  has_notice_period?: boolean;
  notice_period_duration?: string;
  exclude_live_moderation?: boolean;
  has_custom_rate?: boolean;
}

export interface ElevenLabsVoicesSearchResponse {
  voices: ElevenLabsVoice[];
  next_page_token?: string | null;
  total_count?: number;
}

export interface ElevenLabsVoicesListParams {
  next_page_token?: string | null;
  page_size?: number;
  search?: string | null;
  sort?: "created_at_unix" | "name" | null;
  sort_direction?: "asc" | "desc" | null;
  voice_type?: "personal" | "community" | "default" | "workspace" | "non-default" | null;
  category?: "premade" | "cloned" | "generated" | "professional" | string | null;
  fine_tuning_state?:
    | "draft"
    | "not_verified"
    | "not_started"
    | "queued"
    | "fine_tuning"
    | "fine_tuned"
    | "failed"
    | "delayed"
    | string
    | null;
  collection_id?: string | null;
  include_total_count?: boolean;
  voice_ids?: string[];
  show_legacy?: boolean;
}

export interface ElevenLabsVoicesListResponse {
  voices: ElevenLabsVoice[];
  has_more?: boolean;
  total_count?: number;
  next_page_token?: string | null;
}

export interface ElevenLabsVoiceDesignRequest {
  voice_description: string;
  text: string;
  /**
   * Voice design model identifier (e.g. eleven_multilingual_ttv_v2).
   */
  model_id?: string;
  /**
   * Desired audio format for previews.
   */
  output_format?: ElevenLabsTextToSpeechBaseRequest["output_format"];
  /**
   * Optional configuration extras for advanced preview settings.
   */
  guidance_scale?: number;
  quality?: number;
  loudness?: number;
}

export interface ElevenLabsVoiceDesignPreview {
  generated_voice_id: string;
  /**
   * Base64 encoded MP3/Opus audio sample.
   */
  audio_base_64: string;
  /**
   * Downloadable preview URL when present.
   */
  preview_url?: string | null;
  /**
   * Optional speaker separation metadata.
   */
  speaker_separation?: {
    speaker_count?: number;
    separation_enabled?: boolean;
  };
}

export interface ElevenLabsVoiceDesignResponse {
  previews: ElevenLabsVoiceDesignPreview[];
}

export interface ElevenLabsCreateVoiceRequest {
  voice_name: string;
  voice_description?: string;
  generated_voice_id: string;
  /**
   * Optional metadata or labels to attach.
   */
  labels?: Record<string, string>;
  /**
   * Optional voice identifier to overwrite.
   */
  voice_id?: string | null;
  speaker_separation?: {
    speaker_count?: number;
    separation_enabled?: boolean;
  };
}

export interface ElevenLabsCreateVoiceResponse {
  voice_id: string;
  name: string;
  description?: string | null;
  preview_url?: string | null;
  labels?: Record<string, string>;
}

export interface ElevenLabsAgentKnowledgeBaseEntry {
  id: string;
  type: "file" | "url" | "document" | string;
  name?: string;
}

export interface ElevenLabsAgentPromptConfig {
  prompt?: string;
  /**
   * Knowledge sources associated with the agent.
   */
  knowledge_base?: ElevenLabsAgentKnowledgeBaseEntry[];
  /**
   * External tool identifiers connected to the agent.
   */
  tool_ids?: string[];
  /**
   * Built-in system tools enabled for the agent.
   */
  built_in_tools?: string[];
  /**
   * Optional custom LLM configuration.
   */
  llm?: {
    provider?: string;
    model?: string;
    temperature?: number;
    top_p?: number;
    /**
     * Custom headers passed to user-hosted LLMs.
     */
    request_headers?: Record<string, string>;
  };
  /**
   * System prompt dynamic variables expected at runtime.
   */
  dynamic_variables?: Record<string, string>;
}

export interface ElevenLabsAgentTtsConfig {
  /**
   * Primary voice used for agent speech output.
   */
  voice_id?: string;
  /**
   * Toggle baseline speaking rate.
   */
  speed?: number;
  /**
   * Optional list of supported voices for multimodal markup.
   */
  supported_voices?: Array<{
    voice_id: string;
    optimize_streaming_latency?: boolean;
    stability?: number;
    speed?: number;
    similarity_boost?: number;
  }>;
}

export interface ElevenLabsAgentConversationConfig {
  agent?: {
    prompt?: ElevenLabsAgentPromptConfig;
    /**
     * Initial user-facing message.
     */
    first_message?: string;
  };
  tts?: ElevenLabsAgentTtsConfig;
  stt?: {
    model_id?: string;
    language_code?: string | null;
    diarize?: boolean;
    enable_logging?: boolean;
  };
}

export interface ElevenLabsAgentCallLimits {
  max_concurrent_calls?: number;
  max_daily_calls?: number;
  bursting_enabled?: boolean;
}

export interface ElevenLabsAgentWidgetConfig {
  styles?: Record<string, unknown>;
  show_branding?: boolean;
}

export interface ElevenLabsAgentPlatformSettings {
  widget_config?: ElevenLabsAgentWidgetConfig;
  call_limits?: ElevenLabsAgentCallLimits;
  /**
   * Additional platform specific metadata.
   */
  metadata?: Record<string, unknown>;
}

export interface ElevenLabsAgentSystemTools {
  transfer_to_number?: {
    phone_number?: string;
    enable_client_message?: boolean;
  };
  skip_turn?: {
    enabled?: boolean;
  };
}

export interface ElevenLabsCreateAgentRequest {
  agent_name?: string;
  description?: string;
  conversation_config?: ElevenLabsAgentConversationConfig | null;
  platform_settings?: ElevenLabsAgentPlatformSettings | null;
  system_tools?: ElevenLabsAgentSystemTools;
  workspace_overrides?: Record<string, unknown>;
  shareable_page_show_terms?: boolean;
}

export interface ElevenLabsAgent {
  agent_id: string;
  agent_name?: string;
  description?: string;
  conversation_config?: ElevenLabsAgentConversationConfig | null;
  platform_settings?: ElevenLabsAgentPlatformSettings | null;
  system_tools?: ElevenLabsAgentSystemTools;
  workspace_overrides?: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
}

export interface ElevenLabsCreateAgentResponse {
  agent_id: string;
}

export interface ElevenLabsAgentSimulationRequest {
  simulation_specification: {
    simulated_user_config: {
      prompt: {
        prompt: string;
        /**
         * Overrides default LLM for the simulated user.
         */
        llm?: string | null;
        temperature?: number;
      };
    };
    extra_evaluation_criteria?: Array<{
      id: string;
      name: string;
      conversation_goal_prompt: string;
      use_knowledge_base?: boolean;
    }>;
  };
  dynamic_variables?: Record<string, string>;
}

export interface ElevenLabsAgentSimulationResult {
  conversation_id: string;
  transcript: Array<{
    role: "agent" | "user";
    text: string;
    timestamp: string;
  }>;
  metrics?: Record<string, unknown>;
}

export interface ElevenLabsAgentSimulationStreamChunk {
  type: "agent_response" | "user_turn" | "metric" | "event" | string;
  data: unknown;
  is_final?: boolean;
}

export interface ElevenLabsApiErrorResponse {
  error: {
    code?: string | number;
    message: string;
    details?: unknown;
  };
}
