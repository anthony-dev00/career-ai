from typing import List, Dict, Any
from lib.speech.extractors.schema import (
    AudioFeatureSummary,
    VADSegment,
    LoudnessMetrics,
    LongPause,
    FeaturesPayload,
)


def compute_wpm(words: List[dict]) -> float:
    if not words:
        return 0.0
    start = words[0].get("start", 0.0) or 0.0
    end = words[-1].get("end", start) or start
    duration_min = max(1e-6, (end - start) / 60.0)
    return float(len(words) / duration_min)


def compute_long_pauses(words: List[dict], threshold_s: float = 1.5) -> List[LongPause]:
    pauses: List[LongPause] = []
    for a, b in zip(words, words[1:]):
        gap = (b.get("start", 0.0) or 0.0) - (a.get("end", 0.0) or 0.0)
        if gap >= threshold_s:
            pauses.append(
                LongPause(
                    start=float(a.get("end", 0.0) or 0.0),
                    end=float(b.get("start", 0.0) or 0.0),
                    gap=float(gap),
                )
            )
    return pauses


def build_features_payload(
    opensmile_summary: Dict[str, Any],
    librosa_summary: Dict[str, Any],
    vad_segments: List[dict],
    words: List[dict],
    lufs: Dict[str, Any] | None = None,
) -> FeaturesPayload:
    """Merge simple, coach-relevant features into a compact payload for the LLM coach (typed)."""
    wpm = compute_wpm(words)
    long_pauses = compute_long_pauses(words)

    return FeaturesPayload(
        wpm=float(wpm),
        filler_bursts=[],  # LLM-based filler analysis is added later via StructureTool
        long_pauses=long_pauses,
        opensmile=AudioFeatureSummary(**opensmile_summary),
        librosa=AudioFeatureSummary(**librosa_summary),
        vad=[
            VADSegment(
                start=float(s["start"]),
                end=float(s["end"]),
                duration=float(s["duration"]),
            )
            for s in vad_segments
        ],
        loudness=(LoudnessMetrics(**lufs) if lufs else None),
    )
