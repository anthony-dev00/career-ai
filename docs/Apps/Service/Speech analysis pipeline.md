# Speech Analysis Pipeline

Audio feature extraction pipeline that analyzes speech recordings through 5 parallel extractors and produces LLM-powered coaching feedback.

---

## Pipeline Overview

```mermaid
flowchart TD
    A[User records audio] --> B[Deepgram real-time STT]
    A --> C[Upload audio to R2]
    C --> D[Normalize to 16kHz mono WAV]
    D --> E[5 parallel feature extractors]

    E --> E1[OpenSMILE]
    E --> E2[Librosa]
    E --> E3[Loudness]
    E --> E4[Parselmouth]
    E --> E5[VAD]

    E1 --> F[Feature fusion]
    E2 --> F
    E3 --> F
    E4 --> F
    E5 --> F

    F --> G[Structure analysis — LLM]
    G --> H[Coach analysis — LLM]
    H --> I[Results + scorecard]

    B --> T[Transcript available]
    T --> G
```

## The 5 Feature Extractors

All extractors run concurrently on the normalized audio file:

### 1. OpenSMILE -- Acoustic Features

Extracts low-level acoustic descriptors using the opensmile library:

- **MFCCs** (Mel-frequency cepstral coefficients) -- timbral characteristics
- **Spectral features** -- energy distribution across frequency bands
- **Temporal features** -- zero-crossing rate, short-time energy

### 2. Librosa -- Frequency Analysis

Performs spectral analysis using librosa:

- **Spectral centroid** -- brightness of the voice
- **Spectral bandwidth** -- spread of frequencies
- **Spectral rolloff** -- frequency below which most energy is concentrated
- **Chroma features** -- harmonic content

### 3. Loudness -- LUFS Measurement

Measures loudness conforming to broadcast standards:

- **Integrated loudness** (LUFS) -- overall perceived loudness
- **Loudness range** -- dynamic variation in volume
- Identifies sections that are too quiet or too loud for effective communication

### 4. Parselmouth -- Pitch and Prosody

Uses Praat (via Parselmouth) for voice quality analysis:

- **Pitch tracking** -- fundamental frequency (F0) over time
- **Formant analysis** -- vocal tract resonances (F1-F4)
- **Prosody metrics** -- intonation patterns, pitch variability, speaking rate
- **Jitter and shimmer** -- voice stability indicators

### 5. VAD -- Voice Activity Detection

Detects speech vs. silence using WebRTC VAD:

- **Speech segments** -- timestamps of active speech
- **Pause analysis** -- duration and frequency of pauses
- **Speech-to-silence ratio** -- how much of the recording contains speech
- Useful for detecting filler gaps, hesitations, and pacing issues

## Feature Fusion

After all 5 extractors complete, the fusion step combines their outputs into a unified payload. This merged feature set provides a comprehensive acoustic profile that feeds into the LLM analysis stages.

## LLM-Powered Analysis

### Structure Analysis

An LLM evaluates the speech structure using the transcript and acoustic features:

- Opening and closing effectiveness
- Logical flow and transitions
- Key point identification
- Argument coherence

### Coach Analysis

A second LLM pass generates actionable coaching feedback:

- Delivery strengths and areas for improvement
- Pacing and pause recommendations
- Vocal variety and engagement scoring
- Specific suggestions tied to acoustic evidence

## API Endpoints

| Method | Path | Description |
|---|---|---|
| `POST` | `/speech/sessions` | Create a new speech session |
| `GET` | `/speech/sessions/{id}` | Get session details and results |
| `POST` | `/speech/sessions/{id}/analyze` | Trigger analysis on uploaded audio |
| `GET` | `/speech/sessions` | List all speech sessions |
| `POST` | `/speech/sessions/{id}/transcript/submit` | Submit a transcript version |
| `GET` | `/speech/sessions/{id}/transcript/{version}` | Retrieve a specific transcript version |
| `POST` | `/speech/refresh-token` | Refresh Deepgram API token for client-side real-time transcription |

## Deepgram Token Refresh

The web app performs real-time transcription client-side using Deepgram's SDK. Since Deepgram tokens are short-lived, the `POST /speech/refresh-token` endpoint issues fresh tokens so the client can maintain its WebSocket connection to Deepgram without exposing long-lived API keys.

## Sound Analysis Endpoint

| Method | Path | Description |
|---|---|---|
| `POST` | `/sound/analyze` | Analyze merged audio segments from R2 |

This endpoint handles cases where audio is recorded in multiple segments (e.g., from a voice interaction). It fetches and merges the segments from R2, runs the full extraction pipeline, and returns a consolidated scorecard.

## Credit Consumption

Speech billing is completion-based:

1. The analysis job runs and persists final results.
2. When stage is `completed`, the service debits `speech_session` once for that session.
3. Duplicate protection checks transaction metadata (`session_id`) for both:
   - wallet transactions (`wallet_id` + user scope)
   - pooled transactions (`organization_id`)

This ensures pooled organizations are not double-billed when users reopen results or reconnect to streams.

## Related Docs

- [Service README](./README.md) -- service overview and setup
- [CV Analysis Pipeline](./CV%20analysis%20pipeline.md) -- document analysis pipeline
- [Celery Workers](./Celery%20workers.md) -- async scoring that uses speech analysis
