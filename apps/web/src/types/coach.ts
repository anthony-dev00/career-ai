import type { CareerCluster } from "@/types/simulations/data";

// Unified Coach and Transcription Types

// Base word interface that unifies all transcription sources
export interface WordWithTimestamp {
  text: string;
  isFinal: boolean;
  startTime: number;
  endTime: number;
  confidence?: number;
  speaker?: number;
  turnOrder?: number;
  punctuated_word?: string;
  tokenIndex?: number;
}

export interface TranscriptTurnState {
  turnOrder: number;
  /**
   * Complete sentence provided by Deepgram once finalized.
   */
  finalText: string | null;
  /**
   * Latest interim transcript for the active turn.
   */
  interimText: string | null;
  /**
   * Monotonic timestamp to maintain stable ordering.
   */
  updatedAt: number;
}

// Deepgram specific word format (for backward compatibility)
export interface DeepgramWord {
  word: string;
  start: number;
  end: number;
  confidence: number;
  speaker?: number;
  punctuated_word?: string;
}

// Deepgram response types
export interface DeepgramAlternative {
  transcript: string;
  confidence: number;
  words?: DeepgramWord[];
}

export interface DeepgramModelInfo {
  name?: string;
  version?: string;
  arch?: string;
}

export interface DeepgramMetadata {
  request_id?: string;
  model_info?: DeepgramModelInfo;
  model_uuid?: string;
}

export interface DeepgramChannel {
  alternatives: DeepgramAlternative[];
  metadata?: {
    request_id?: string;
    model_info?: {
      name?: string;
      version?: string;
      arch?: string;
    };
  };
}

// Main transcription response
export interface DeepgramTranscriptionResponse {
  type: "Results";
  channel: DeepgramChannel;
  metadata?: DeepgramMetadata;
  channel_index?: number[];
  duration?: number;
  start?: number;
  is_final?: boolean;
  from_finalize?: boolean;
  speech_final?: boolean;
}

// Finalize response
export interface DeepgramFinalizeResponse {
  type: "Finalize";
  channel: number;
}

// Metadata response
export interface DeepgramMetadataResponse {
  type: "Metadata";
  request_id: string;
  sha256: string;
  created: string;
  duration: number;
  channels: number;
  transaction_key?: string;
}

// Close stream response
export interface DeepgramCloseStreamResponse {
  type: "CloseStream";
  request_id: string;
  sha256: string;
  created: string;
  duration: number;
  channels: number;
  transaction_key?: string;
}

// Close frame response
export interface DeepgramCloseFrame {
  code:
    | "close_normal"
    | "close_going_away"
    | "close_protocol_error"
    | "close_unsupported_data"
    | "close_no_status_received"
    | "close_abnormal_closure"
    | "close_invalid_frame_payload_data"
    | "close_policy_violation"
    | "close_message_too_big"
    | "close_mandatory_extension"
    | "close_internal_error"
    | "close_service_restart"
    | "close_try_again_later"
    | "close_bad_gateway"
    | "close_tls_handshake";
  payload:
    | "close_normal"
    | "close_going_away"
    | "close_protocol_error"
    | "close_unsupported_data"
    | "close_no_status_received"
    | "close_abnormal_closure"
    | "close_invalid_frame_payload_data"
    | "close_policy_violation"
    | "close_message_too_big"
    | "close_mandatory_extension"
    | "close_internal_error"
    | "close_service_restart"
    | "close_try_again_later"
    | "close_bad_gateway"
    | "close_tls_handshake";
}

// Union type for all possible Deepgram responses
export type DeepgramResponse =
  | DeepgramTranscriptionResponse
  | DeepgramFinalizeResponse
  | DeepgramMetadataResponse
  | DeepgramCloseStreamResponse
  | DeepgramCloseFrame;

// Type guard functions
export const isTranscriptionResponse = (
  response: DeepgramResponse
): response is DeepgramTranscriptionResponse => {
  return "type" in response && response.type === "Results";
};

export const isFinalizeResponse = (
  response: DeepgramResponse
): response is DeepgramFinalizeResponse => {
  return "type" in response && response.type === "Finalize";
};

export const isMetadataResponse = (
  response: DeepgramResponse
): response is DeepgramMetadataResponse => {
  return "type" in response && response.type === "Metadata";
};

export const isCloseStreamResponse = (
  response: DeepgramResponse
): response is DeepgramCloseStreamResponse => {
  return "type" in response && response.type === "CloseStream";
};

export const isCloseFrame = (
  response: DeepgramResponse
): response is DeepgramCloseFrame => {
  return "code" in response && "payload" in response;
};

// Transcript JSON structure as stored in R2
export interface StoredTranscriptData {
  sessionId: string;
  wordsWithTimestamps: WordWithTimestamp[];
  fullTranscript: string;
  createdAt: string;
  duration: number;
}

// Transcript data for analysis (simplified)
export interface TranscriptAnalysisData {
  words: WordWithTimestamp[];
  fullTranscript: string;
}

// Unified session state that works with both Deepgram and AssemblyAI
export interface CoachSessionState {
  // Connection state
  isConnected: boolean;
  isRecording: boolean;
  isLoading: boolean;

  // Authentication
  token: string | null;
  expiresAt: string | null;

  // Session management
  sessionId: string | null;
  sessionDuration: number;

  // Error handling
  error: string | null;

  // Transcript data
  transcript: string;
  currentTranscript: string;
  isTranscriptLoading: boolean;
  words: WordWithTimestamp[];
  currentTurnOrder: number;
  turns: TranscriptTurnState[];

  // Post-recording state
  isPostRecording: boolean;
  isAnalyzing: boolean;
  completedWords: WordWithTimestamp[];
  recordedAudio: Blob | null;

  // Current speech state
  currentSpeech: string;
}

export interface CoachWarmupPlan {
  cluster: CareerCluster;
  role: string;
  durationMinutes: number;
  generatedAt: string;
  script: string;
}

// Props for component interfaces
export interface RecordingInterfaceProps {
  isConnected: boolean;
  isRecording: boolean;
  isLoading: boolean;
  isAnalyzing?: boolean;
  sessionDuration: number;
  currentSpeech?: string;
  onStartSession: () => void;
  onStartRecording: () => void;
  onStopRecording: () => void;
  onEndSession: () => void;
  onResetSession?: () => void;
  onGenerateText?: (payload: { cluster: CareerCluster; role: string }) => Promise<void> | void;
  onClearScript?: () => void;
  onCopyScript?: (script: string) => void;
  warmupPlan?: CoachWarmupPlan | null;
  warmupLoading?: boolean;
  warmupError?: string | null;
}

export interface LiveTranscriptProps {
  isConnected: boolean;
  isTranscriptLoading: boolean;
  currentTurnOrder: number;
  turns: TranscriptTurnState[];
}

export interface TranscriptSidebarProps {
  words: WordWithTimestamp[];
  onStartNewSession: () => void;
  onResetSession: () => void;
}

export interface AnalysisSectionProps {
  isAnalyzing: boolean;
  onSkipAnalysis: () => void;
}

export interface PostRecordingLayoutProps {
  words: WordWithTimestamp[];
  isAnalyzing: boolean;
  sessionData?: SpeechCoachSessionData | null;
  onStartNewSession: () => void;
  onResetSession: () => void;
  onSkipAnalysis: () => void;
}

export interface ErrorDisplayProps {
  error: string | null;
}

// Audio processing configuration
export interface AudioConfig {
  sampleRate: number;
  apiBase: string;
  params: URLSearchParams;
}

// Session management
export interface CoachSession {
  id: string;
  startTime: Date;
  endTime?: Date;
  duration: number;
  transcript: WordWithTimestamp[];
  analysisResult?: Record<string, unknown>;
}

// Analysis states
export type AnalysisState = "idle" | "processing" | "completed" | "error";

// Speech coach session types (transcript data stored only in R2)
export interface SpeechCoachSessionData {
  id: string;
  userId: string;
  createdAt: Date;
  endedAt?: Date;
  updatedAt: Date;
  fullTranscript?: string;
  transcript?: string;
  script?: string;
  cluster?: string;
  jobRole?: string;
  started?: boolean;

  // Audio and transcript storage (R2 references only)
  audioFileUrl?: string;
  audioFileKey?: string;
  transcriptFileUrl?: string;
  transcriptFileKey?: string; // Required for transcript access

  // Session metadata
  duration?: number;
  title?: string;
  summary?: string;

  // Analysis results
  analysisResults?: Record<string, unknown>;

  // Technical metadata
  audioFormat?: string;
  audioSize?: number;
  sampleRate?: number;
}

export interface SaveSessionRequest {
  sessionId: string;
  duration: number;
  audioBlob?: string; // base64 encoded
  // Transcript data - will be saved to R2, not database
  wordsWithTimestamps?: WordWithTimestamp[];
  fullTranscript?: string;
  title?: string;
  summary?: string;
  audioFormat?: string;
  sampleRate?: number;
}

export interface AudioPlayerState {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  currentWordIndex?: number;
}

// Token response from API
export interface TokenResponse {
  token: string;
  expires_at?: string;
}

// Coach settings/preferences
export interface CoachPreferences {
  language: string;
  autoSave: boolean;
  analysisDepth: "basic" | "standard" | "comprehensive";
  enableNotifications: boolean;
}

// Coach metadata from server
export interface CoachMetadata {
  version: string;
  supportedLanguages: string[];
  maxSessionDuration: number;
  features: {
    realTimeTranscription: boolean;
    wordLevelTimestamps: boolean;
    speechAnalysis: boolean;
    voiceCoaching: boolean;
  };
}

// Coach quota information
export interface CoachQuota {
  maxSessionsPerMonth: number;
  maxSessionDurationMinutes: number;
  maxRecordingSize: number; // in MB
  availableSessions: number;
}

// Utility functions for type conversion
export const convertDeepgramToWord = (
  deepgramWord: DeepgramWord,
  isFinal: boolean = true,
  turnOrder: number = 0
): WordWithTimestamp => ({
  text: deepgramWord.word,
  isFinal,
  startTime: deepgramWord.start,
  endTime: deepgramWord.end,
  confidence: deepgramWord.confidence,
  speaker: deepgramWord.speaker,
  turnOrder,
  punctuated_word: deepgramWord.punctuated_word,
});

export const convertToDeepgramWord = (
  word: WordWithTimestamp
): DeepgramWord => ({
  word: word.text,
  start: word.startTime,
  end: word.endTime,
  confidence: word.confidence || 0.5,
  speaker: word.speaker,
  punctuated_word: word.punctuated_word,
});
