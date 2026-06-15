"""Pure OpenSMILE feature extraction microservice helpers.

- No database or authorization
- Input: raw audio bytes
- Output: Pydantic AudioFeatureExtractionResult
"""

from lib.speech.extractors.audio import normalize_to_wav16k_mono
from lib.speech.extractors.osmile import extract_opensmile_features_from_bytes
from lib.speech.extractors.schema import AudioFeatureExtractionResult


def extract_opensmile_features(audio_bytes: bytes, sample_rate: int = 16000) -> AudioFeatureExtractionResult:
    """Normalize audio and extract OpenSMILE features."""
    wav = normalize_to_wav16k_mono(audio_bytes)
    return extract_opensmile_features_from_bytes(wav, sample_rate=sample_rate)
