from typing import Optional, Tuple
import io
import numpy as np

from .schema import ParselmouthMetrics


try:
    import parselmouth

    _PARSELMOUTH_AVAILABLE = True
except Exception:
    parselmouth = None  # type: ignore
    _PARSELMOUTH_AVAILABLE = False

try:
    import soundfile as sf

    _SOUNDFILE_AVAILABLE = True
except Exception:
    sf = None  # type: ignore
    _SOUNDFILE_AVAILABLE = False


class ParselmouthExtractor:
    """Extract jitter, shimmer, HNR, and formants (F1-F3) using Parselmouth/Praat.

    Returns ParselmouthMetrics with None values if library is unavailable.
    """

    def __init__(self, sample_rate: int = 16000):
        self.sample_rate = int(sample_rate)

    def extract_from_bytes(self, audio_bytes: bytes) -> ParselmouthMetrics:
        y, sr = self._load_audio_from_bytes(audio_bytes)
        if y is None or sr is None or not _PARSELMOUTH_AVAILABLE:
            return ParselmouthMetrics(
                sample_rate=sr if sr else None,
            )
        return self.extract_from_array(y, sr)

    def extract_from_array(self, y: np.ndarray, sr: int) -> ParselmouthMetrics:
        if not _PARSELMOUTH_AVAILABLE:
            return ParselmouthMetrics(sample_rate=sr)

        # Ensure mono float64 for Parselmouth
        if y.ndim == 2:
            y = np.mean(y, axis=1)
        y = np.nan_to_num(y, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float64)

        snd = parselmouth.Sound(y, sampling_frequency=sr)

        # Voice report for jitter/shimmer
        try:
            point_process = parselmouth.praat.call(
                snd, "To PointProcess (periodic, cc)", 75, 500
            )
            jitter_local = float(
                parselmouth.praat.call(
                    point_process, "Get jitter (local)", 0, 0, 0.0001, 0.02, 1.3
                )
            )
            shimmer_local = float(
                parselmouth.praat.call(
                    [snd, point_process],
                    "Get shimmer (local)",
                    0,
                    0,
                    0.0001,
                    0.02,
                    1.3,
                    1.6,
                )
            )
        except Exception:
            jitter_local = None
            shimmer_local = None

        # HNR — compute on voiced frames only.
        #
        # Bug fix: previously this used `.values.mean()` which averages over EVERY
        # frame including silence. Silent frames carry Praat's sentinel value
        # (~-200 dB) and drag the mean to large negative numbers (e.g. -78 dB on
        # a clean 29s clip). Praat's built-in `Get mean` skips invalid frames
        # automatically; we fall back to filtering the sentinel manually if that
        # call fails.
        try:
            harm = parselmouth.praat.call(
                snd, "To Harmonicity (cc)", 0.01, 75, 0.1, 1.0
            )
            try:
                hnr = float(parselmouth.praat.call(harm, "Get mean", 0, 0))
                if not np.isfinite(hnr):
                    raise ValueError("non-finite hnr from Praat Get mean")
            except Exception:
                vals = np.asarray(harm.values, dtype=float).ravel()
                # Praat marks unvoiced/invalid frames with very negative values
                # (commonly -200). Keep only frames with plausible HNR.
                vals = vals[np.isfinite(vals) & (vals > -100)]
                hnr = float(vals.mean()) if vals.size else None
        except Exception:
            hnr = None

        # Pitch series → voiced ratio + semitone fallback (mean + range).
        # The semitone values are intended as a fallback when openSMILE's
        # eGeMAPS pitch values are absent (column-name drift, install issue,
        # or short-clip failure). Same convention as eGeMAPS: semitones from
        # 27.5 Hz, i.e. 12 * log2(f / 27.5).
        voiced_ratio: Optional[float] = None
        pitch_semitone_mean: Optional[float] = None
        pitch_semitone_range: Optional[float] = None
        try:
            pitch = snd.to_pitch(time_step=0.01, pitch_ceiling=500)
            freqs = np.asarray(pitch.selected_array["frequency"], dtype=float)
            total_frames = freqs.size
            voiced_mask = freqs > 0
            voiced_frames = int(np.sum(voiced_mask))
            voiced_ratio = float(voiced_frames / max(1, total_frames))
            voiced_freqs = freqs[voiced_mask]
            if voiced_freqs.size >= 4:
                semitones = 12.0 * np.log2(voiced_freqs / 27.5)
                pitch_semitone_mean = float(np.mean(semitones))
                pitch_semitone_range = float(
                    np.percentile(semitones, 95) - np.percentile(semitones, 5)
                )
        except Exception:
            pass

        # Formants (F1–F3) using Burg
        f1_mean = f1_std = f2_mean = f2_std = f3_mean = f3_std = None
        try:
            formants = parselmouth.praat.call(
                snd, "To Formant (burg)", 0.01, 5, 5500, 0.025, 50
            )
            times = np.arange(0, snd.duration, 0.01)
            f1, f2, f3 = [], [], []
            for t in times:
                try:
                    f1.append(
                        parselmouth.praat.call(
                            formants, "Get value at time", 1, t, "Hertz", "Linear"
                        )
                    )
                    f2.append(
                        parselmouth.praat.call(
                            formants, "Get value at time", 2, t, "Hertz", "Linear"
                        )
                    )
                    f3.append(
                        parselmouth.praat.call(
                            formants, "Get value at time", 3, t, "Hertz", "Linear"
                        )
                    )
                except Exception:
                    continue

            def _stats(arr):
                arr = np.array([x for x in arr if x and np.isfinite(x)], dtype=float)
                if arr.size == 0:
                    return None, None
                return float(np.mean(arr)), float(np.std(arr))

            f1_mean, f1_std = _stats(f1)
            f2_mean, f2_std = _stats(f2)
            f3_mean, f3_std = _stats(f3)
        except Exception:
            pass

        return ParselmouthMetrics(
            sample_rate=sr,
            jitter_local=jitter_local,
            shimmer_local=shimmer_local,
            hnr_db=hnr,
            voiced_frame_ratio=voiced_ratio,
            f1_mean_hz=f1_mean,
            f1_std_hz=f1_std,
            f2_mean_hz=f2_mean,
            f2_std_hz=f2_std,
            f3_mean_hz=f3_mean,
            f3_std_hz=f3_std,
            pitch_semitone_mean=pitch_semitone_mean,
            pitch_semitone_range=pitch_semitone_range,
        )

    def _load_audio_from_bytes(
        self, audio_bytes: bytes
    ) -> Tuple[Optional[np.ndarray], Optional[int]]:
        if not _SOUNDFILE_AVAILABLE:
            return None, None
        with io.BytesIO(audio_bytes) as bio:
            try:
                y, sr = sf.read(bio, dtype="float64", always_2d=False)
            except Exception:
                return None, None
        if y is None or len(y) == 0:
            return None, None
        if y.ndim == 2:
            y = np.mean(y, axis=1)
        return y, int(sr)


def extract_parselmouth_from_bytes(
    audio_bytes: bytes, sample_rate: int = 16000
) -> ParselmouthMetrics:
    extractor = ParselmouthExtractor(sample_rate=sample_rate)
    return extractor.extract_from_bytes(audio_bytes)
