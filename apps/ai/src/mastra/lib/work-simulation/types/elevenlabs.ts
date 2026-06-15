export interface ElevenLabsVoiceSettings {
  stability?: number;
  similarity_boost?: number;
  style?: number;
  use_speaker_boost?: boolean;
  speed?: number;
}

export interface ElevenLabsTextToSpeechConvertRequest {
  text: string;
  model_id?: string;
  voice_settings?: ElevenLabsVoiceSettings | null;
}

export interface ElevenLabsVoice {
  voice_id: string;
  name?: string;
  display_name?: string;
  category?: string;
  preview_url?: string | null;
  labels?: Record<string, string> | null;
}

export interface ElevenLabsVoicesListParams {
  page_size?: number;
}

export interface ElevenLabsVoicesListResponse {
  voices?: ElevenLabsVoice[];
}

export interface ElevenLabsApiErrorResponse {
  error?: {
    status?: number;
    message?: string;
  };
  message?: string;
}
