"""Pure parselmouth/Praat metrics microservice helpers."""

from lib.speech.extractors.audio import normalize_to_wav16k_mono
from lib.speech.extractors.parselmouth import extract_parselmouth_from_bytes
from lib.speech.extractors.schema import ParselmouthMetrics


def extract_parselmouth(audio_bytes: bytes, sample_rate: int = 16000) -> ParselmouthMetrics:
    """Normalize audio and compute Praat/Parselmouth voice metrics."""
    wav = normalize_to_wav16k_mono(audio_bytes)
    return extract_parselmouth_from_bytes(wav, sample_rate=sample_rate)
