"""Pure Librosa feature extraction microservice helpers."""

from lib.speech.extractors.audio import normalize_to_wav16k_mono
from lib.speech.extractors.librosa import extract_librosa_features_from_bytes
from lib.speech.extractors.schema import AudioFeatureExtractionResult


def extract_librosa_features(audio_bytes: bytes, sample_rate: int = 16000) -> AudioFeatureExtractionResult:
    """Normalize audio and extract Librosa features."""
    wav = normalize_to_wav16k_mono(audio_bytes)
    return extract_librosa_features_from_bytes(wav, sample_rate=sample_rate)
