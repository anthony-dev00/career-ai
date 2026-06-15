"""Pure VAD microservice helpers."""

from lib.speech.extractors.audio import normalize_to_wav16k_mono
from lib.speech.extractors.vad import VADExtractor
from lib.speech.extractors.schema import VADResult

_vad = VADExtractor(sample_rate=16000)


def extract_vad_segments(audio_bytes: bytes) -> VADResult:
    """Normalize audio and run VAD to return speech segments and stats."""
    wav = normalize_to_wav16k_mono(audio_bytes)
    return _vad.process_bytes(wav)
