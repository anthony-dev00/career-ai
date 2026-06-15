from typing import Optional, Tuple, Dict, Any
import io
import numpy as np


try:
    import pyloudnorm as pyln

    _PLOUDNORM_AVAILABLE = True
except Exception:
    pyln = None  # type: ignore
    _PLOUDNORM_AVAILABLE = False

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


class LoudnessExtractor:
    """Compute LUFS metrics using pyloudnorm when available.

    Returns a dict with keys:
      - lufs_integrated
      - lufs_short_term_mean
      - loudness_range
      - sample_rate
    """

    def __init__(self, sample_rate: int = 16000):
        self.sample_rate = int(sample_rate)

    def extract_from_bytes(self, audio_bytes: bytes) -> Dict[str, Optional[float]]:
        y, sr = self._load_audio_from_bytes(audio_bytes)
        if y is None or sr is None:
            return {
                "lufs_integrated": None,
                "lufs_short_term_mean": None,
                "loudness_range": None,
                "sample_rate": None,
            }
        return self.extract_from_array(y, sr)

    def extract_from_array(self, y: np.ndarray, sr: int) -> Dict[str, Optional[float]]:
        # Ensure mono float32
        if y.ndim == 2:
            y = np.mean(y, axis=1)
        y = np.nan_to_num(y, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)

        # Resample if needed
        if int(sr) != self.sample_rate and _LIBROSA_AVAILABLE:
            y = librosa.resample(y=y, orig_sr=sr, target_sr=self.sample_rate)
            sr = self.sample_rate

        if not _PLOUDNORM_AVAILABLE:
            return {
                "lufs_integrated": None,
                "lufs_short_term_mean": None,
                "loudness_range": None,
                "sample_rate": sr,
            }

        meter = pyln.Meter(sr)  # uses ITU-R BS.1770 loudness meter

        try:
            lufs_integrated = float(meter.integrated_loudness(y))
        except Exception:
            lufs_integrated = None

        try:
            loudness_range = float(meter.loudness_range(y))
            if not np.isfinite(loudness_range):
                loudness_range = None
        except Exception:
            loudness_range = None

        # pyloudnorm 0.2.x doesn't expose a public short-term API. Approximate
        # the short-term mean from 3s sliding-window integrated loudness.
        lufs_short_term_mean = None
        try:
            win = int(3 * sr)
            if y.size >= win:
                hop = max(1, int(0.1 * sr))
                blocks = []
                for start in range(0, y.size - win + 1, hop):
                    val = meter.integrated_loudness(y[start : start + win])
                    if np.isfinite(val):
                        blocks.append(val)
                if blocks:
                    lufs_short_term_mean = float(np.mean(blocks))
        except Exception:
            lufs_short_term_mean = None

        return {
            "lufs_integrated": lufs_integrated,
            "lufs_short_term_mean": lufs_short_term_mean,
            "loudness_range": loudness_range,
            "sample_rate": sr,
        }

    def _load_audio_from_bytes(
        self, audio_bytes: bytes
    ) -> Tuple[Optional[np.ndarray], Optional[int]]:
        if not _SOUNDFILE_AVAILABLE:
            return None, None
        with io.BytesIO(audio_bytes) as bio:
            try:
                y, sr = sf.read(bio, dtype="float32", always_2d=False)
            except Exception:
                return None, None
        if y is None or len(y) == 0:
            return None, None
        if y.ndim == 2:
            y = np.mean(y, axis=1)
        return y, int(sr)


def extract_loudness_from_bytes(
    audio_bytes: bytes, sample_rate: int = 16000
) -> Dict[str, Optional[float]]:
    extractor = LoudnessExtractor(sample_rate=sample_rate)
    return extractor.extract_from_bytes(audio_bytes)
