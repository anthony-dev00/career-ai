from typing import Optional, Tuple
import io

import numpy as np

from .schema import (
    AudioFeatureSummary,
    AudioTimeseries,
    AudioFeatureExtractionResult,
    AudioExtractionBackend,
)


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


class LibrosaFeatureExtractor:
    """Librosa-based audio feature extraction (prosody-oriented).

    - Accepts audio bytes, loads mono float32, resamples to target SR
    - Computes RMS energy stats and frames
    - Estimates pitch (pyin → yin fallback) and converts to semitones
    - Computes spectral flux proxy from spectrum differences
    - Reports clipping ratio
    - Returns AudioFeatureExtractionResult (summary + timeseries)
    """

    def __init__(self, sample_rate: int = 16000):
        self.sample_rate = int(sample_rate)

    def extract_from_bytes(self, audio_bytes: bytes) -> AudioFeatureExtractionResult:
        y, sr = self._load_audio_from_bytes(audio_bytes)
        if y is None or sr is None:
            raise RuntimeError(
                "Failed to load audio. Ensure 'soundfile' is installed and audio bytes are valid."
            )
        return self.extract_from_array(y, sr)

    def extract_from_array(
        self, y: np.ndarray, sr: int
    ) -> AudioFeatureExtractionResult:
        if not _LIBROSA_AVAILABLE:
            raise RuntimeError("'librosa' is required for librosa feature extraction.")

        # Resample if needed
        if int(sr) != self.sample_rate:
            y = librosa.resample(y=y, orig_sr=sr, target_sr=self.sample_rate)
            sr = self.sample_rate

        # Convert to mono
        if y.ndim == 2:
            y = np.mean(y, axis=1)

        # Normalize
        y = np.nan_to_num(y, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)

        hop_length = 512
        frame_length = 2048
        duration_s = float(len(y) / float(sr))

        # RMS
        rms_frames = librosa.feature.rms(
            y=y, frame_length=frame_length, hop_length=hop_length
        ).flatten()
        rms_mean = (
            float(np.mean(rms_frames))
            if rms_frames.size
            else float(np.sqrt(np.mean(np.square(y))))
        )
        rms_std = float(np.std(rms_frames)) if rms_frames.size else 0.0

        # Pitch estimation (Hz) → semitones from 27.5 Hz
        pitch_hz = None
        try:
            pitch_hz, _, _ = librosa.pyin(
                y=y,
                fmin=librosa.note_to_hz("C2"),
                fmax=librosa.note_to_hz("C7"),
                sr=sr,
                frame_length=frame_length,
                hop_length=hop_length,
            )
        except Exception:
            try:
                pitch_hz = librosa.yin(
                    y=y,
                    fmin=librosa.note_to_hz("C2"),
                    fmax=librosa.note_to_hz("C7"),
                    sr=sr,
                    frame_length=frame_length,
                    hop_length=hop_length,
                )
            except Exception:
                pitch_hz = None

        if pitch_hz is not None:
            pitch_valid = np.array(pitch_hz, dtype=float)
            pitch_valid = pitch_valid[
                (~np.isnan(pitch_valid)) & np.isfinite(pitch_valid) & (pitch_valid > 0)
            ]
            if pitch_valid.size:
                pitch_semitone = 12.0 * np.log2(pitch_valid / 27.5)
                pitch_semitone_mean = float(np.mean(pitch_semitone))
                pitch_semitone_range = float(
                    np.max(pitch_semitone) - np.min(pitch_semitone)
                )
                voiced_ratio = float(len(pitch_valid) / max(1, len(pitch_hz)))
            else:
                pitch_semitone_mean = None
                pitch_semitone_range = None
                voiced_ratio = 0.0
        else:
            pitch_semitone_mean = None
            pitch_semitone_range = None
            voiced_ratio = None

        # Spectral flux proxy
        spectral_flux_mean = None
        try:
            S = np.abs(librosa.stft(y, n_fft=2048, hop_length=hop_length))
            S_norm = S / np.maximum(np.sum(S, axis=0, keepdims=True), 1e-9)
            diff = np.diff(S_norm, axis=1)
            spectral_flux_mean = (
                float(np.mean(np.sqrt((diff * diff).sum(axis=0))))
                if diff.size
                else None
            )
        except Exception:
            spectral_flux_mean = None

        clipping_ratio = float(np.mean(np.abs(y) >= 0.999))

        # Build summary
        summary = AudioFeatureSummary(
            duration_s=duration_s,
            rms_mean=rms_mean,
            rms_std=rms_std,
            pitch_semitone_mean=pitch_semitone_mean,
            pitch_semitone_range=pitch_semitone_range,
            voiced_ratio=voiced_ratio,
            loudness_mean=None,
            loudness_std=None,
            spectral_flux_mean=spectral_flux_mean,
            spectral_flux_std=None,
            clipping_ratio=clipping_ratio,
            functionals=[],
        )

        # Timeseries
        n_frames = len(rms_frames)
        time_s = (
            (np.arange(n_frames) * hop_length / float(sr)).astype(float).tolist()
            if n_frames
            else []
        )
        timeseries = AudioTimeseries(
            time_s=time_s,
            pitch_semitone=None,  # If needed, could compute frame-wise; omitted for cost
            loudness=None,
            rms_energy=rms_frames.astype(float).tolist() if n_frames else [],
            spectral_flux=None,
        )

        return AudioFeatureExtractionResult(
            summary=summary,
            timeseries=timeseries,
            backend=[
                AudioExtractionBackend(
                    key="engine",
                    value="librosa",
                ),
                AudioExtractionBackend(
                    key="sample_rate",
                    value=sr,
                ),
            ],
        )

    def _load_audio_from_bytes(
        self, audio_bytes: bytes
    ) -> Tuple[Optional[np.ndarray], Optional[int]]:
        if not _SOUNDFILE_AVAILABLE:
            return None, None
        with io.BytesIO(audio_bytes) as bio:
            y, sr = sf.read(bio, dtype="float32", always_2d=False)
        if y is None or len(y) == 0:
            return None, None
        if y.ndim == 2:
            y = np.mean(y, axis=1)
        return y, int(sr)


def extract_librosa_features_from_bytes(
    audio_bytes: bytes, sample_rate: int = 16000
) -> AudioFeatureExtractionResult:
    extractor = LibrosaFeatureExtractor(sample_rate=sample_rate)
    return extractor.extract_from_bytes(audio_bytes)
