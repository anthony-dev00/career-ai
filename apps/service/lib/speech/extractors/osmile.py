"""
OpenSMILE-based audio feature extraction for speech coaching.

This module exposes a high-level extractor that:
- Accepts raw audio bytes
- Loads and resamples to target sample-rate (default 16 kHz)
- Extracts eGeMAPS v02 Low-Level Descriptors (LLD) and Functionals via the
  official OpenSMILE Python SDK (PyPI package: `opensmile`)
- Derives additional convenient metrics (pitch stats, loudness stats,
  voiced ratio, clipping ratio, spectral flux, etc.)
- Provides a lightweight timeseries of key LLDs for downstream analysis
- Falls back to librosa-based prosody features if OpenSMILE is not available
  or fails

Notes:
- For librosa fallback, the metrics are approximate and do not replace the
  full quality of eGeMAPS but provide useful prosodic summaries.
"""

from typing import Dict, Any, Optional, List, Tuple
import io
import math

import numpy as np
import pandas as pd

from .schema import (
    AudioFeatureSummary,
    AudioTimeseries,
    AudioFeatureExtractionResult,
    OpenSMILEFunctionals,
    AudioExtractionBackend,
)


# Optional imports with availability flags to keep this module importable
try:
    import opensmile as osmile

    OPENSMILE_AVAILABLE = True
except Exception:
    osmile = None  # type: ignore
    OPENSMILE_AVAILABLE = False

try:
    import soundfile as sf

    SOUNDFILE_AVAILABLE = True
except Exception:
    sf = None  # type: ignore
    SOUNDFILE_AVAILABLE = False

try:
    import librosa

    LIBROSA_AVAILABLE = True
except Exception:
    librosa = None  # type: ignore
    LIBROSA_AVAILABLE = False


class OpenSmileFeatureExtractor:
    """High-level feature extractor using OpenSMILE with librosa fallback."""

    def __init__(self, sample_rate: int = 16000):
        self.sample_rate = int(sample_rate)

        # Prepare OpenSMILE extractors if available
        self._smile_func = None
        self._smile_lld = None

        if OPENSMILE_AVAILABLE:
            # eGeMAPS v02: feature set which is trusted for the best results.
            self._smile_func = osmile.Smile(
                feature_set=osmile.FeatureSet.eGeMAPSv02,
                feature_level=osmile.FeatureLevel.Functionals,
            )
            self._smile_lld = osmile.Smile(
                feature_set=osmile.FeatureSet.eGeMAPSv02,
                feature_level=osmile.FeatureLevel.LowLevelDescriptors,
            )

    def extract_from_bytes(self, audio_bytes: bytes) -> AudioFeatureExtractionResult:
        """Extract OpenSMILE eGeMAPS features from raw audio bytes.

        Returns a structured AudioFeatureExtractionResult containing:
        - summary: functionals + derived metrics
        - timeseries: selected LLD streams with timestamps (if available)
        - backend: engine metadata
        """
        waveform, sr = self._load_audio_from_bytes(audio_bytes)
        if waveform is None or sr is None:
            raise RuntimeError(
                "Failed to load audio. Ensure 'soundfile' is installed and audio bytes are valid."
            )

        # Prefer OpenSMILE; fall back to librosa-derived metrics on failure
        if (
            OPENSMILE_AVAILABLE
            and self._smile_func is not None
            and self._smile_lld is not None
        ):
            try:
                func_df = self._smile_func.process_signal(waveform, self.sample_rate)
                lld_df = self._smile_lld.process_signal(waveform, self.sample_rate)

                summary = self._build_summary_from_opensmile(func_df, lld_df, waveform)
                timeseries = self._extract_key_lld_series(lld_df)

                return AudioFeatureExtractionResult(
                    summary=summary,
                    timeseries=timeseries,
                    backend=[
                        AudioExtractionBackend(
                            key="engine",
                            value="opensmile",
                        ),
                        AudioExtractionBackend(
                            key="sample_rate",
                            value=self.sample_rate,
                        ),
                    ],
                )
            except Exception as e:
                # Fall through to librosa-based prosody
                return self._fallback_librosa_summary(waveform, error=str(e))
        else:
            return self._fallback_librosa_summary(waveform)

    def _load_audio_from_bytes(
        self, audio_bytes: bytes
    ) -> Tuple[Optional[np.ndarray], Optional[int]]:
        """Load audio from bytes, convert to mono float32, resample to target SR."""
        if not SOUNDFILE_AVAILABLE:
            return None, None

        with io.BytesIO(audio_bytes) as bio:
            # always_2d=False to keep mono as (n,), multi-channel as (n, ch)
            data, sr = sf.read(bio, dtype="float32", always_2d=False)

        if data is None or len(data) == 0:
            return None, None

        # Convert to mono if needed
        if data.ndim == 2:
            data = np.mean(data, axis=1)

        # Resample if needed
        if int(sr) != int(self.sample_rate):
            if not LIBROSA_AVAILABLE:
                raise RuntimeError(
                    f"Input SR {sr} != target SR {self.sample_rate} and librosa is not available for resampling."
                )
            data = librosa.resample(y=data, orig_sr=sr, target_sr=self.sample_rate)
            sr = self.sample_rate

        # Ensure finite float32
        data = np.nan_to_num(data, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)
        return data, int(sr)

    def _build_summary_from_opensmile(
        self,
        func_df: "pd.DataFrame",
        lld_df: "pd.DataFrame",
        waveform: np.ndarray,
    ) -> AudioFeatureSummary:
        """Compose a compact summary from functionals + derived metrics."""
        # Functionals (single row)
        if func_df.shape[0] == 0:
            func_dict: Dict[str, Any] = {}
        else:
            func_dict = func_df.iloc[0].to_dict()

        # Derived metrics from LLD and raw waveform
        derived = self._derive_metrics_from_lld_and_wave(lld_df, waveform)

        # Pull voice-quality functionals if present (jitter/shimmer/HNR)
        # eGeMAPSv02 functionals often expose keys like: 'jitterLocal_sma_ddmean', 'shimmerLocal_sma_ddmean', 'HNRdBACF_sma_amean'
        # We will try common names; if present, surface as part of derived summary for coaching.
        vq_keys = [
            "jitterLocal_sma_amean",
            "jitterLocal_sma_ddmean",
            "jitterLocal_sma3nz_amean",
            "shimmerLocal_sma_amean",
            "shimmerLocal_sma_ddmean",
            "shimmerLocal_sma3nz_amean",
            "HNRdBACF_sma_amean",
            "HNRdBACF_sma_ddmean",
        ]
        vq: Dict[str, Any] = {}
        for k in vq_keys:
            if k in func_dict:
                try:
                    vq[k] = float(func_dict.get(k))
                except Exception:
                    vq[k] = None

        if vq:
            derived.update(
                {
                    "jitter_local": vq.get("jitterLocal_sma_amean")
                    or vq.get("jitterLocal_sma_ddmean")
                    or vq.get("jitterLocal_sma3nz_amean"),
                    "shimmer_local": vq.get("shimmerLocal_sma_amean")
                    or vq.get("shimmerLocal_sma_ddmean")
                    or vq.get("shimmerLocal_sma3nz_amean"),
                    "hnr": vq.get("HNRdBACF_sma_amean")
                    or vq.get("HNRdBACF_sma_ddmean"),
                }
            )

        # Transform functionals dict into typed list
        functionals_list: List[OpenSMILEFunctionals] = []
        for k, v in (func_dict or {}).items():
            try:
                functionals_list.append(
                    OpenSMILEFunctionals(
                        name=str(k),
                        value=(
                            float(v)
                            if isinstance(v, (int, float, str))
                            and str(v).replace(".", "", 1).isdigit()
                            else str(v)
                        ),
                    )
                )
            except Exception:
                functionals_list.append(OpenSMILEFunctionals(name=str(k), value=str(v)))

        # Create AudioFeatureSummary with all metrics
        return AudioFeatureSummary(
            duration_s=float(len(waveform) / float(self.sample_rate)),
            rms_mean=derived.get("rms_mean", 0.0),
            rms_std=derived.get("rms_std"),
            pitch_semitone_mean=derived.get("pitch_semitone_mean"),
            pitch_semitone_range=derived.get("pitch_semitone_range"),
            voiced_ratio=derived.get("voiced_ratio"),
            loudness_mean=derived.get("loudness_mean"),
            loudness_std=derived.get("loudness_std"),
            spectral_flux_mean=derived.get("spectral_flux_mean"),
            spectral_flux_std=derived.get("spectral_flux_std"),
            clipping_ratio=derived.get("clipping_ratio", 0.0),
            functionals=functionals_list,
        )

    def _derive_metrics_from_lld_and_wave(
        self, lld_df: "pd.DataFrame", waveform: np.ndarray
    ) -> Dict[str, Any]:
        """Derive convenient metrics from LLD timeseries and raw waveform.

        Includes:
        - pitch_mean, pitch_range (semitones)
        - voiced_ratio (fraction of frames with finite pitch)
        - loudness_mean, loudness_std
        - rms_mean, rms_std (waveform-based)
        - spectral_flux_mean (if available)
        - clipping_ratio (share of samples near full-scale)
        """
        metrics: Dict[str, Any] = {}

        # Pitch in semitones from 27.5 Hz (OpenSMILE eGeMAPS convention)
        pitch_col = None
        for cand in [
            "F0semitoneFrom27.5Hz_sma3nz",
            "F0semitoneFrom27.5Hz_sma3",
            "F0semitoneFrom27_5Hz_sma3nz",
        ]:
            if cand in lld_df.columns:
                pitch_col = cand
                break

        if pitch_col is not None:
            pitch_series = pd.to_numeric(lld_df[pitch_col], errors="coerce")
            pitch_vals = (
                pitch_series.replace([np.inf, -np.inf], np.nan).dropna().to_numpy()
            )
            if pitch_vals.size > 0:
                metrics["pitch_semitone_mean"] = float(np.mean(pitch_vals))
                metrics["pitch_semitone_range"] = float(
                    np.max(pitch_vals) - np.min(pitch_vals)
                )
                metrics["voiced_ratio"] = float(
                    len(pitch_vals) / max(1, len(pitch_series))
                )
            else:
                metrics["pitch_semitone_mean"] = None
                metrics["pitch_semitone_range"] = None
                metrics["voiced_ratio"] = 0.0
        else:
            metrics["pitch_semitone_mean"] = None
            metrics["pitch_semitone_range"] = None
            metrics["voiced_ratio"] = None

        # Loudness
        loudness_col = None
        for cand in ["loudness_sma3", "loudness_sma3nz"]:
            if cand in lld_df.columns:
                loudness_col = cand
                break
        if loudness_col is not None:
            loud = pd.to_numeric(lld_df[loudness_col], errors="coerce").replace(
                [np.inf, -np.inf], np.nan
            )
            metrics["loudness_mean"] = (
                float(loud.mean(skipna=True)) if loud.size > 0 else None
            )
            metrics["loudness_std"] = (
                float(loud.std(skipna=True)) if loud.size > 0 else None
            )
        else:
            metrics["loudness_mean"] = None
            metrics["loudness_std"] = None

        # Spectral flux (if available)
        flux_col = None
        for cand in ["spectralFlux_sma3", "spectralFlux_sma3nz"]:
            if cand in lld_df.columns:
                flux_col = cand
                break
        if flux_col is not None:
            flux = pd.to_numeric(lld_df[flux_col], errors="coerce").replace(
                [np.inf, -np.inf], np.nan
            )
            metrics["spectral_flux_mean"] = (
                float(flux.mean(skipna=True)) if flux.size > 0 else None
            )
            metrics["spectral_flux_std"] = (
                float(flux.std(skipna=True)) if flux.size > 0 else None
            )
        else:
            metrics["spectral_flux_mean"] = None
            metrics["spectral_flux_std"] = None

        # Waveform-based RMS and clipping
        rms = float(np.sqrt(np.mean(np.square(waveform.astype(np.float64)))))
        rms_std = (
            float(
                np.std(
                    librosa.feature.rms(
                        y=waveform, frame_length=2048, hop_length=512
                    ).flatten()
                )
            )
            if LIBROSA_AVAILABLE
            else None
        )
        metrics["rms_mean"] = rms
        metrics["rms_std"] = rms_std

        # Clipping ratio: proportion of samples within 0.1 dBFS of full scale
        # Full scale assumed at |x| >= 0.999 (float PCM range [-1, 1])
        clip_thresh = 0.999
        metrics["clipping_ratio"] = float(np.mean(np.abs(waveform) >= clip_thresh))

        return metrics

    def _extract_key_lld_series(self, lld_df: "pd.DataFrame") -> AudioTimeseries:
        """Return a compact set of LLD timeseries for downstream analysis.

        Includes time_s and selected columns when present.
        """
        # Ensure numeric index in seconds if available (opensmile uses time index)
        if isinstance(lld_df.index, pd.MultiIndex):
            # Uncommon for opensmile; fallback to integer positions
            time_s = np.arange(len(lld_df)) * 0.01  # assume 10 ms hop
        else:
            try:
                time_s = lld_df.index.to_numpy(dtype=float)
            except Exception:
                time_s = np.arange(len(lld_df)) * 0.01

        keys_to_try: List[Tuple[str, str]] = [
            ("F0semitoneFrom27.5Hz_sma3nz", "pitch_semitone"),
            ("loudness_sma3", "loudness"),
            ("pcm_RMSenergy_sma", "rms_energy"),
            ("spectralFlux_sma3", "spectral_flux"),
        ]

        # Initialize with time series
        time_series = time_s.astype(float).tolist()
        pitch_semitone = None
        loudness = None
        rms_energy = None
        spectral_flux = None

        for raw_key, public_key in keys_to_try:
            if raw_key in lld_df.columns:
                col = pd.to_numeric(lld_df[raw_key], errors="coerce").replace(
                    [np.inf, -np.inf], np.nan
                )
                data = col.astype(float).tolist()

                if public_key == "pitch_semitone":
                    pitch_semitone = data
                elif public_key == "loudness":
                    loudness = data
                elif public_key == "rms_energy":
                    rms_energy = data
                elif public_key == "spectral_flux":
                    spectral_flux = data

        return AudioTimeseries(
            time_s=time_series,
            pitch_semitone=pitch_semitone,
            loudness=loudness,
            rms_energy=rms_energy,
            spectral_flux=spectral_flux,
        )

    # -------------------------------
    def _fallback_librosa_summary(
        self, waveform: np.ndarray, error: Optional[str] = None
    ) -> AudioFeatureExtractionResult:
        """Approximate prosody metrics using librosa if OpenSMILE is unavailable or fails."""
        if not LIBROSA_AVAILABLE:
            # Minimal safe output if librosa is also unavailable
            duration_s = float(len(waveform) / float(self.sample_rate))
            rms_mean = float(np.sqrt(np.mean(np.square(waveform.astype(np.float64)))))

            summary = AudioFeatureSummary(
                duration_s=duration_s,
                rms_mean=rms_mean,
                rms_std=None,
                pitch_semitone_mean=None,
                pitch_semitone_range=None,
                voiced_ratio=None,
                loudness_mean=None,
                loudness_std=None,
                spectral_flux_mean=None,
                spectral_flux_std=None,
                clipping_ratio=float(np.mean(np.abs(waveform) >= 0.999)),
                functionals=[],
            )

            timeseries = AudioTimeseries(
                time_s=[],
                pitch_semitone=None,
                loudness=None,
                rms_energy=None,
                spectral_flux=None,
            )

            return AudioFeatureExtractionResult(
                summary=summary,
                timeseries=timeseries,
                backend=[
                    AudioExtractionBackend(
                        key="engine",
                        value="librosa_fallback_minimal",
                    ),
                    AudioExtractionBackend(
                        key="error",
                        value=error,
                    ),
                    AudioExtractionBackend(
                        key="sample_rate",
                        value=self.sample_rate,
                    ),
                ],
            )

        # Frame parameters
        hop_length = 512
        frame_length = 2048
        duration_s = float(len(waveform) / float(self.sample_rate))

        # RMS
        rms_frames = librosa.feature.rms(
            y=waveform, frame_length=frame_length, hop_length=hop_length
        ).flatten()
        rms_mean = (
            float(np.mean(rms_frames))
            if rms_frames.size
            else float(np.sqrt(np.mean(np.square(waveform))))
        )
        rms_std = float(np.std(rms_frames)) if rms_frames.size else 0.0

        # Pitch via PYIN (robust) fall back to YIN on failure
        pitch_hz = None
        try:
            pitch_hz, _, _ = librosa.pyin(
                y=waveform,
                fmin=librosa.note_to_hz("C2"),
                fmax=librosa.note_to_hz("C7"),
                sr=self.sample_rate,
                frame_length=frame_length,
                hop_length=hop_length,
            )
        except Exception:
            try:
                pitch_hz = librosa.yin(
                    y=waveform,
                    fmin=librosa.note_to_hz("C2"),
                    fmax=librosa.note_to_hz("C7"),
                    sr=self.sample_rate,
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
                # Convert Hz to semitone relative to 27.5 Hz
                semitone = 12.0 * np.log2(pitch_valid / 27.5)
                pitch_semitone_mean = float(np.mean(semitone))
                pitch_semitone_range = float(np.max(semitone) - np.min(semitone))
                voiced_ratio = float(len(pitch_valid) / max(1, len(pitch_hz)))
            else:
                pitch_semitone_mean = None
                pitch_semitone_range = None
                voiced_ratio = 0.0
        else:
            pitch_semitone_mean = None
            pitch_semitone_range = None
            voiced_ratio = None

        # Spectral centroid and its variability as a proxy for brightness/dynamics
        centroid = librosa.feature.spectral_centroid(
            y=waveform, sr=self.sample_rate, hop_length=hop_length
        ).flatten()
        spectral_flux = None
        try:
            S = np.abs(librosa.stft(waveform, n_fft=2048, hop_length=hop_length))
            S_norm = S / np.maximum(np.sum(S, axis=0, keepdims=True), 1e-9)
            diff = np.diff(S_norm, axis=1)
            spectral_flux = (
                float(np.mean(np.sqrt((diff * diff).sum(axis=0))))
                if diff.size
                else None
            )
        except Exception:
            spectral_flux = None

        # Build uniform summary
        summary = AudioFeatureSummary(
            duration_s=duration_s,
            rms_mean=rms_mean,
            rms_std=rms_std,
            pitch_semitone_mean=pitch_semitone_mean,
            pitch_semitone_range=pitch_semitone_range,
            voiced_ratio=voiced_ratio,
            loudness_mean=None,  # not directly available in librosa
            loudness_std=None,
            spectral_flux_mean=spectral_flux,
            spectral_flux_std=None,
            clipping_ratio=float(np.mean(np.abs(waveform) >= 0.999)),
            functionals=[],
        )

        # Timeseries (compact)
        n_frames = len(rms_frames)
        time_s = (
            (np.arange(n_frames) * hop_length / float(self.sample_rate))
            .astype(float)
            .tolist()
            if n_frames
            else []
        )
        timeseries = AudioTimeseries(
            time_s=time_s,
            pitch_semitone=None,  # Could be added if needed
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
                    value="librosa_fallback",
                ),
                AudioExtractionBackend(
                    key="error",
                    value=error,
                ),
                AudioExtractionBackend(
                    key="sample_rate",
                    value=self.sample_rate,
                ),
            ],
        )


# Convenience functional API
def extract_opensmile_features_from_bytes(
    audio_bytes: bytes, sample_rate: int = 16000
) -> AudioFeatureExtractionResult:
    """Functional wrapper around OpenSmileFeatureExtractor."""
    extractor = OpenSmileFeatureExtractor(sample_rate=sample_rate)
    return extractor.extract_from_bytes(audio_bytes)
