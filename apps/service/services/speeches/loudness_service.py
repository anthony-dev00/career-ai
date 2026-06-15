"""Pure loudness (LUFS) microservice helpers."""

from lib.speech.extractors.audio import normalize_to_wav16k_mono
from lib.speech.extractors.loudness import extract_loudness_from_bytes
from lib.speech.extractors.schema import LoudnessMetrics


def extract_loudness(audio_bytes: bytes, sample_rate: int = 16000) -> LoudnessMetrics:
    """Normalize audio and compute LUFS-based loudness metrics."""
    wav = normalize_to_wav16k_mono(audio_bytes)
    return extract_loudness_from_bytes(wav, sample_rate=sample_rate)
