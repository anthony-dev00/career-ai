"""Feature fusion helper to combine extractor outputs for downstream analysis."""

from typing import List, Dict, Any

from lib.speech.fusion.features import build_features_payload
from lib.speech.extractors.schema import (
    AudioFeatureExtractionResult,
    LoudnessMetrics,
    FeaturesPayload,
    ParselmouthMetrics,
    VADResult,
)


def build_features(
    *,
    words: List[Dict[str, Any]],
    opensmile: AudioFeatureExtractionResult,
    librosa: AudioFeatureExtractionResult,
    vad: VADResult,
    loudness: LoudnessMetrics,
    parselmouth: ParselmouthMetrics | None = None,
) -> FeaturesPayload:
    """Combine extractor outputs into a single FeaturesPayload."""
    payload = build_features_payload(
        opensmile.summary.model_dump(),
        librosa.summary.model_dump(),
        [s.model_dump() if hasattr(s, "model_dump") else s for s in vad.segments],
        words,
        lufs=loudness,
    )
    payload.parselmouth = parselmouth
    return payload
