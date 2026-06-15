from typing import Optional, Tuple, List
import io

import numpy as np

from .schema import VADSegment, VADResult


try:
    import soundfile as sf

    _SOUNDFILE_AVAILABLE = True
except Exception:
    sf = None  # type: ignore
    _SOUNDFILE_AVAILABLE = False

try:
    import librosa

    _LIBROSA_AVAILABLE = True
except Exception:
    librosa = None  # type: ignore
    _LIBROSA_AVAILABLE = False

try:
    import webrtcvad

    _WEBRTCVAD_AVAILABLE = True
except Exception:
    webrtcvad = None  # type: ignore
    _WEBRTCVAD_AVAILABLE = False


class VADExtractor:
    """Voice Activity Detection with optional WebRTC VAD and numpy fallback.

    - Accepts audio bytes, loads mono float32, resamples to 16 kHz
    - Uses WebRTC VAD on 10/20/30 ms frames when available
    - Falls back to simple energy-based VAD if WebRTC VAD is unavailable
    - Returns merged speech segments with basic stats
    """

    def __init__(
        self,
        sample_rate: int = 16000,
        frame_ms: int = 30,
        aggressiveness: int = 1,  # 1 (not 2) — level 2 over-segments speech, breaking live transcription
        min_speech_ms: int = 200,
        min_silence_ms: int = 300,
        max_merge_gap_ms: int = 200,
    ):
        # WebRTC constraints: frame size must be 10, 20, or 30 ms
        if frame_ms not in (10, 20, 30):
            frame_ms = 30

        self.sample_rate = int(sample_rate)
        self.frame_ms = int(frame_ms)
        self.aggressiveness = max(0, min(3, int(aggressiveness)))
        self.min_speech_ms = int(min_speech_ms)
        self.min_silence_ms = int(min_silence_ms)
        self.max_merge_gap_ms = int(max_merge_gap_ms)

        self._frame_length = int(self.sample_rate * self.frame_ms / 1000)

        # Prepare VAD if available
        self._vad = None
        if _WEBRTCVAD_AVAILABLE:
            self._vad = webrtcvad.Vad(self.aggressiveness)

    # -------------------------------
    # Public API
    # -------------------------------
    def process_bytes(self, audio_bytes: bytes) -> VADResult:
        waveform, sr = self._load_audio_from_bytes(audio_bytes)
        if waveform is None or sr is None:
            raise RuntimeError(
                "Failed to load audio. Ensure 'soundfile' is installed and audio bytes are valid."
            )
        return self.process_array(waveform, sr)

    def process_array(self, waveform: np.ndarray, sr: int) -> VADResult:
        # Resample if needed
        if int(sr) != self.sample_rate:
            if not _LIBROSA_AVAILABLE:
                raise RuntimeError(
                    f"Input SR {sr} != target SR {self.sample_rate} and librosa is not available for resampling."
                )
            waveform = librosa.resample(
                y=waveform, orig_sr=sr, target_sr=self.sample_rate
            )

        # Convert to mono if needed
        if waveform.ndim == 2:
            waveform = np.mean(waveform, axis=1)

        # Normalize to float32
        waveform = np.nan_to_num(waveform, nan=0.0, posinf=0.0, neginf=0.0).astype(
            np.float32
        )

        speech_flags = (
            self._webrtc_vad_flags(waveform)
            if self._vad is not None
            else self._energy_vad_flags(waveform)
        )

        segments = self._flags_to_segments(speech_flags)

        # Compute stats
        total_duration = float(len(waveform) / float(self.sample_rate))
        speech_dur = float(sum(seg.end - seg.start for seg in segments))
        silence_dur = max(0.0, total_duration - speech_dur)
        speech_ratio = (speech_dur / total_duration) if total_duration > 0 else 0.0

        return VADResult(
            segments=segments,
            speech_ratio=speech_ratio,
            num_segments=len(segments),
            total_speech_duration=speech_dur,
            total_silence_duration=silence_dur,
            sample_rate=self.sample_rate,
            frame_ms=self.frame_ms,
            backend="webrtcvad" if self._vad is not None else "energy_fallback",
        )

    # -------------------------------
    # Audio loading
    # -------------------------------
    def _load_audio_from_bytes(
        self, audio_bytes: bytes
    ) -> Tuple[Optional[np.ndarray], Optional[int]]:
        if not _SOUNDFILE_AVAILABLE:
            return None, None
        with io.BytesIO(audio_bytes) as bio:
            data, sr = sf.read(bio, dtype="float32", always_2d=False)
        if data is None or len(data) == 0:
            return None, None
        # Convert to mono
        if data.ndim == 2:
            data = np.mean(data, axis=1)
        return data, int(sr)

    # -------------------------------
    # VAD backends
    # -------------------------------
    def _webrtc_vad_flags(self, waveform: np.ndarray) -> np.ndarray:
        """Compute speech flags per frame using WebRTC VAD."""
        # Convert float32 [-1,1] to 16-bit PCM bytes
        pcm16 = np.clip(waveform, -1.0, 1.0)
        pcm16 = (pcm16 * 32768.0).astype(np.int16)
        raw = pcm16.tobytes()

        frame_len = self._frame_length
        byte_per_sample = 2
        bytes_per_frame = frame_len * byte_per_sample

        num_frames = len(pcm16) // frame_len
        flags = np.zeros(num_frames, dtype=bool)

        for i in range(num_frames):
            start_b = i * bytes_per_frame
            end_b = start_b + bytes_per_frame
            frame_bytes = raw[start_b:end_b]
            # WebRTC requires exact frame sizes and SR ∈ {8000,16000,32000,48000}
            is_speech = self._vad.is_speech(frame_bytes, self.sample_rate)  # type: ignore
            flags[i] = bool(is_speech)

        return flags

    def _energy_vad_flags(self, waveform: np.ndarray) -> np.ndarray:
        """Simple energy-based VAD as a fallback when WebRTC VAD is unavailable."""
        frame_len = self._frame_length
        num_frames = len(waveform) // frame_len
        if num_frames <= 0:
            return np.zeros(0, dtype=bool)

        frames = waveform[: num_frames * frame_len].reshape(num_frames, frame_len)
        # RMS energy per frame
        rms = np.sqrt(np.mean(frames.astype(np.float64) ** 2, axis=1))
        # Adaptive threshold: median + small offset
        thr = float(np.median(rms) * 1.2)
        flags = rms > thr
        return flags

    # -------------------------------
    # Post-processing
    # -------------------------------
    def _flags_to_segments(self, flags: np.ndarray) -> List[VADSegment]:
        """Merge frame-level flags into time segments with constraints."""
        segments: List[VADSegment] = []
        if flags.size == 0:
            return segments

        frame_dur = self.frame_ms / 1000.0
        min_speech_frames = int(np.ceil(self.min_speech_ms / self.frame_ms))
        min_silence_frames = int(np.ceil(self.min_silence_ms / self.frame_ms))
        max_merge_gap_frames = int(np.floor(self.max_merge_gap_ms / self.frame_ms))

        # Find runs of True
        start_idx = None
        last_true_idx = None
        for i, f in enumerate(flags):
            if f:
                if start_idx is None:
                    start_idx = i
                last_true_idx = i
            elif start_idx is not None:
                # End of a speech run
                segments.append((start_idx, last_true_idx))
                start_idx = None
                last_true_idx = None
        if start_idx is not None and last_true_idx is not None:
            segments.append((start_idx, last_true_idx))

        # Enforce minimum speech length and merge close segments
        pruned: List[Tuple[int, int]] = []
        for s, e in segments:
            if (e - s + 1) >= min_speech_frames:
                pruned.append((s, e))

        merged: List[Tuple[int, int]] = []
        for seg in pruned:
            if not merged:
                merged.append(seg)
                continue
            prev_s, prev_e = merged[-1]
            gap = seg[0] - prev_e - 1
            if gap <= max_merge_gap_frames:
                merged[-1] = (prev_s, seg[1])
            else:
                merged.append(seg)

        # Map to time, enforce min silence between segments (optional refinement)
        final_segments: List[VADSegment] = []
        for s, e in merged:
            start_t = s * frame_dur
            end_t = (e + 1) * frame_dur
            final_segments.append(
                VADSegment(
                    start=float(start_t),
                    end=float(end_t),
                    duration=float(end_t - start_t),
                )
            )

        # Optionally drop segments separated by too-short silence
        if min_silence_frames > 0 and len(final_segments) > 1:
            refined: List[VADSegment] = []
            refined.append(final_segments[0])
            for seg in final_segments[1:]:
                prev = refined[-1]
                silence = seg.start - prev.end
                if silence * 1000.0 < self.min_silence_ms and (
                    seg.duration < 0.2 or prev.duration < 0.2
                ):
                    # Merge if tiny silence and one of the segments is very short
                    new_end = seg.end
                    refined[-1] = VADSegment(
                        start=prev.start, end=new_end, duration=new_end - prev.start
                    )
                else:
                    refined.append(seg)
            final_segments = refined

        return final_segments
