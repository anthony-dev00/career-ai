from __future__ import annotations

import io
from loguru import logger
import wave
import re
from typing import Any, Dict, List, Optional, Sequence

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, ValidationError

from lib.speech.orchestrator import SpeechOrchestrator
from lib.speech.extractors.audio import normalize_to_wav16k_mono
from lib.speech.extractors.schema import FeaturesPayload
from lib.speech.tools.schema import CoachReport, ScoreItem
from middleware.internal_secret import verify_internal_secret
from services.r2 import r2_service

router = APIRouter(
    prefix="/sound",
    tags=["sound"],
    dependencies=[Depends(verify_internal_secret)],
)

_orchestrator = SpeechOrchestrator()


class AnalyzeSoundRequest(BaseModel):
    audio_keys: List[str] = Field(..., min_length=1, description="List of R2 object keys that compose the full audio stream")
    words: Optional[List[Dict[str, Any]]] = Field(default=None, description="Optional word-level transcript data")
    preferences: Optional[Dict[str, Any]] = Field(default=None, description="Optional scoring preferences or targets")


class MetricDetail(BaseModel):
    key: str
    label: str
    value: Optional[float] = Field(
        default=None, description="Raw numeric value when available"
    )
    unit: Optional[str] = Field(default=None, description="Unit for the value")
    target: Optional[str] = Field(
        default=None, description="Target or healthy range description"
    )
    status: Optional[str] = Field(
        default=None, description="good | warn | risk style hints"
    )
    description: Optional[str] = Field(
        default=None, description="Short explanation of this metric"
    )
    display_value: Optional[str] = Field(
        default=None, description="Pre-formatted value for UI display"
    )


class ScoreDimension(BaseModel):
    key: str
    label: str
    score: float
    grade: Optional[str] = Field(
        default=None, description="Letter grade derived from score"
    )
    rationale: Optional[str] = None
    metrics: List[MetricDetail] = Field(
        default_factory=list, description="Supporting metric details"
    )


class AnalyzeSoundResponse(BaseModel):
    success: bool = True
    overall_score: float
    summary: str
    scorecard: List[ScoreDimension]
    report: CoachReport


async def _load_and_normalize_audio(keys: List[str]) -> List[bytes]:
    segments: List[bytes] = []
    for key in keys:
        blob = await r2_service.download_file(key)
        if not blob:
            continue
        normalized = normalize_to_wav16k_mono(blob)
        segments.append(normalized)
    if not segments:
        raise HTTPException(status_code=400, detail="No playable audio segments were found for the requested keys")
    return segments


def _concat_wav_segments(frames: List[bytes]) -> bytes:
    if not frames:
        raise HTTPException(status_code=400, detail="No audio frames to merge")

    output = io.BytesIO()
    nchannels = sampwidth = framerate = None

    with wave.open(output, "wb") as writer:
        for idx, segment in enumerate(frames):
            with wave.open(io.BytesIO(segment), "rb") as reader:
                params = (reader.getnchannels(), reader.getsampwidth(), reader.getframerate())
                if idx == 0:
                    nchannels, sampwidth, framerate = params
                    writer.setnchannels(nchannels)
                    writer.setsampwidth(sampwidth)
                    writer.setframerate(framerate)
                elif params != (nchannels, sampwidth, framerate):
                    raise HTTPException(
                        status_code=400,
                        detail="Audio segments must share the same channel count, sample width, and frame rate.",
                    )
                writer.writeframes(reader.readframes(reader.getnframes()))

    output.seek(0)
    return output.read()


def _measure_duration_seconds(payload: bytes) -> Optional[float]:
    try:
        with wave.open(io.BytesIO(payload), "rb") as reader:
            frame_rate = reader.getframerate()
            if frame_rate <= 0:
                return None
            total_frames = reader.getnframes()
            return float(total_frames) / float(frame_rate)
    except wave.Error:
        return None


@router.post("/analyze", response_model=AnalyzeSoundResponse)
async def analyze_sound(payload: AnalyzeSoundRequest):
    segments = await _load_and_normalize_audio(payload.audio_keys)
    merged_audio = _concat_wav_segments(segments)
    audio_duration = _measure_duration_seconds(merged_audio)
    words = payload.words or []
    preferences = payload.preferences or {}

    final_report: Optional[CoachReport] = None
    features_snapshot: Optional[FeaturesPayload] = None

    async for event in _orchestrator.analyze(
        audio_bytes=merged_audio,
        words=words,
        cancel_event=None,
        preferences=preferences,
    ):
        if (
            event.event_type == "section_complete"
            and event.data
            and getattr(event.data, "completed_section", None) == "structure"
            and event.data.result
        ):
            try:
                features_snapshot = FeaturesPayload.model_validate(event.data.result)
            except ValidationError:
                features_snapshot = None

        if event.event_type == "final_result" and event.data and event.data.result:
            try:
                final_report = CoachReport.parse_obj(event.data.result)
            except Exception as exc:
                raise HTTPException(status_code=500, detail=f"Invalid analysis payload: {exc}")

    if not final_report:
        raise HTTPException(status_code=500, detail="Speech analysis did not return a final report")


    scorecard_dimensions = _build_enhanced_scorecard(
        words=words,
        features=features_snapshot,
        duration_seconds=audio_duration,
        coach_report=final_report,
    )
    if not scorecard_dimensions:
        scorecard_dimensions = [
            ScoreDimension(key="overall", label="Overall", score=0.0, grade="F")
        ]

    overall = sum(dim.score for dim in scorecard_dimensions) / max(1, len(scorecard_dimensions))

    response_payload = AnalyzeSoundResponse(
        overall_score=overall,
        summary=final_report.summary,
        scorecard=scorecard_dimensions,
        report=final_report,
    )
    logger.debug("AnalyzeSoundResponse payload", payload=response_payload.model_dump())
    return response_payload


def _build_score_dimensions(score_items: Optional[List[ScoreItem]]) -> List[ScoreDimension]:
    if not score_items:
        return []

    dimensions: List[ScoreDimension] = []
    for idx, item in enumerate(score_items, start=1):
        label = item.name or f"Dimension {idx}"
        key = _slugify(label) or f"dimension_{idx}"
        dimensions.append(
            ScoreDimension(
                key=key,
                label=label,
                score=float(item.score),
                grade=_grade_for_score(float(item.score)),
                rationale=item.rationale,
            )
        )
    return dimensions


def _build_enhanced_scorecard(
    *,
    words: List[Dict[str, Any]],
    features: Optional[FeaturesPayload],
    duration_seconds: Optional[float],
    coach_report: CoachReport,
) -> List[ScoreDimension]:
    computed: List[ScoreDimension] = []
    coach_lookup = {
        _slugify(item.name or f"dimension-{idx}"): item
        for idx, item in enumerate(coach_report.scorecard or [], start=1)
        if item.name
    }

    computed_dims = [
        _pace_dimension(words, features, duration_seconds, coach_lookup.get("pace")),
        _pause_dimension(features, duration_seconds, coach_lookup.get("pauses")),
        _filler_dimension(words, features, duration_seconds, coach_lookup.get("fillers")),
        _loudness_dimension(features, coach_lookup.get("loudness")),
        _clarity_dimension(features, coach_lookup.get("clarity")),
        _variety_dimension(features, coach_lookup.get("variety")),
    ]

    computed.extend(filter(None, computed_dims))

    fallback = _build_score_dimensions(coach_report.scorecard)
    return _merge_dimensions(computed, fallback)


def _merge_dimensions(
    primary: Sequence[ScoreDimension],
    fallback: Sequence[ScoreDimension],
) -> List[ScoreDimension]:
    merged: List[ScoreDimension] = []
    seen: Dict[str, ScoreDimension] = {}

    for dimension in primary:
        merged.append(dimension)
        seen[dimension.key] = dimension

    for dimension in fallback:
        existing = seen.get(dimension.key)
        if existing:
            if not existing.rationale and dimension.rationale:
                existing.rationale = dimension.rationale
            continue
        merged.append(dimension)
        seen[dimension.key] = dimension

    return merged


def _pace_dimension(
    words: List[Dict[str, Any]],
    features: Optional[FeaturesPayload],
    duration_seconds: Optional[float],
    coach_item: Optional[ScoreItem],
) -> Optional[ScoreDimension]:
    wpm = float(features.wpm) if features and features.wpm else _estimate_wpm(words, duration_seconds)
    if not wpm or wpm <= 0:
        return None

    score = _score_in_range(wpm, lower=135, upper=175, tolerance=80)
    if score is None:
        return None

    rationale = f"Pace averaged {wpm:.0f} words per minute (target 135–175)."
    if coach_item and coach_item.rationale:
        rationale = f"{rationale} {coach_item.rationale}"

    return ScoreDimension(
        key="pace",
        label="Pace",
        score=score,
        grade=_grade_for_score(score),
        rationale=rationale,
        metrics=[
            MetricDetail(
                key="wpm",
                label="Words per minute",
                value=round(wpm, 2),
                display_value=f"{wpm:.0f} wpm",
                unit="wpm",
                target="135–175 wpm",
                status=_status_for_score(score),
            )
        ],
    )


def _pause_dimension(
    features: Optional[FeaturesPayload],
    duration_seconds: Optional[float],
    coach_item: Optional[ScoreItem],
) -> Optional[ScoreDimension]:
    if not features:
        return None
    pauses = features.long_pauses or []
    if not pauses:
        return None

    duration = _resolve_duration(features, duration_seconds)
    if not duration:
        return None

    pause_seconds = sum(pause.gap for pause in pauses if pause.gap)
    duration_minutes = duration / 60.0 if duration else None
    if not duration_minutes or duration_minutes <= 0:
        return None

    pause_seconds_per_min = pause_seconds / duration_minutes
    score = _score_with_ceiling(pause_seconds_per_min, ceiling=8.0, tolerance=12.0)
    if score is None:
        return None

    pause_count = len(pauses)
    rationale = (
        f"Long pauses consumed {pause_seconds_per_min:.1f}s per minute "
        f"across {pause_count} gaps (target ≤8s/min)."
    )
    if coach_item and coach_item.rationale:
        rationale = f"{rationale} {coach_item.rationale}"

    return ScoreDimension(
        key="pauses",
        label="Pauses",
        score=score,
        grade=_grade_for_score(score),
        rationale=rationale,
        metrics=[
            MetricDetail(
                key="pause_seconds_per_min",
                label="Pause load",
                value=round(pause_seconds_per_min, 2),
                display_value=f"{pause_seconds_per_min:.1f} sec/min",
                unit="sec/min",
                target="≤ 8 sec/min",
                status=_status_for_score(score),
            ),
            MetricDetail(
                key="pause_count",
                label="Detected pauses",
                value=float(pause_count),
                display_value=str(pause_count),
                description="Long pauses ≥1.5s",
            ),
        ],
    )


def _filler_dimension(
    words: List[Dict[str, Any]],
    features: Optional[FeaturesPayload],
    duration_seconds: Optional[float],
    coach_item: Optional[ScoreItem],
) -> Optional[ScoreDimension]:
    if not words:
        return None

    duration = _resolve_duration(features, duration_seconds, words=words)
    if not duration or duration <= 0:
        return None

    duration_minutes = duration / 60.0
    if duration_minutes <= 0:
        return None

    filler_count = _count_filler_words(words)
    rate = filler_count / duration_minutes

    score = _score_with_ceiling(rate, ceiling=3.0, tolerance=5.0)
    if score is None:
        return None

    rationale = (
        f"Detected {filler_count} filler words "
        f"({rate:.1f} per minute, goal ≤3)."
    )
    if coach_item and coach_item.rationale:
        rationale = f"{rationale} {coach_item.rationale}"

    return ScoreDimension(
        key="fillers",
        label="Filler control",
        score=score,
        grade=_grade_for_score(score),
        rationale=rationale,
        metrics=[
            MetricDetail(
                key="filler_rate",
                label="Rate",
                value=round(rate, 2),
                display_value=f"{rate:.1f} per min",
                unit="per min",
                target="≤ 3 per min",
                status=_status_for_score(score),
            ),
            MetricDetail(
                key="filler_count",
                label="Count",
                value=float(filler_count),
                display_value=str(filler_count),
            ),
        ],
    )


def _loudness_dimension(
    features: Optional[FeaturesPayload],
    coach_item: Optional[ScoreItem],
) -> Optional[ScoreDimension]:
    if not features:
        return None

    loudness = features.loudness.lufs_integrated if features.loudness else None
    if loudness is None and features.opensmile and features.opensmile.loudness_mean is not None:
        loudness = features.opensmile.loudness_mean

    if loudness is None:
        return None

    score = _score_in_range(loudness, lower=-20.5, upper=-16.5, tolerance=6.0)
    if score is None:
        return None

    rationale = (
        f"Average loudness measured {loudness:.1f} LUFS, "
        "ideal range is roughly −20 to −16."
    )
    if coach_item and coach_item.rationale:
        rationale = f"{rationale} {coach_item.rationale}"

    metrics = [
        MetricDetail(
            key="loudness",
            label="Integrated loudness",
            value=round(loudness, 2),
            display_value=f"{loudness:.1f} LUFS",
            unit="LUFS",
            target="−20 to −16",
            status=_status_for_score(score),
        )
    ]

    if features.loudness and features.loudness.loudness_range is not None:
        metrics.append(
            MetricDetail(
                key="loudness_range",
                label="Loudness range",
                value=round(features.loudness.loudness_range, 2),
                display_value=f"{features.loudness.loudness_range:.1f} LU",
                unit="LU",
                description="Dynamics across the conversation",
            )
        )

    return ScoreDimension(
        key="loudness",
        label="Loudness",
        score=score,
        grade=_grade_for_score(score),
        rationale=rationale,
        metrics=metrics,
    )


def _clarity_dimension(
    features: Optional[FeaturesPayload],
    coach_item: Optional[ScoreItem],
) -> Optional[ScoreDimension]:
    if not features or not features.parselmouth:
        return None

    jitter = features.parselmouth.jitter_local
    shimmer = features.parselmouth.shimmer_local
    hnr = features.parselmouth.hnr_db

    sub_scores: List[float] = []
    metrics: List[MetricDetail] = []

    if jitter is not None:
        jitter_score = _score_with_ceiling(jitter, ceiling=0.015, tolerance=0.02)
        if jitter_score is not None:
            sub_scores.append(jitter_score)
            metrics.append(
                MetricDetail(
                    key="jitter",
                    label="Pitch jitter",
                    value=round(jitter, 4),
                    display_value=f"{jitter * 100:.2f}%",
                    unit="fraction",
                    target="≤ 1.5%",
                    status=_status_for_score(jitter_score),
                )
            )

    if shimmer is not None:
        shimmer_score = _score_with_ceiling(shimmer, ceiling=0.04, tolerance=0.05)
        if shimmer_score is not None:
            sub_scores.append(shimmer_score)
            metrics.append(
                MetricDetail(
                    key="shimmer",
                    label="Amplitude shimmer",
                    value=round(shimmer, 4),
                    display_value=f"{shimmer * 100:.2f}%",
                    unit="fraction",
                    target="≤ 4%",
                    status=_status_for_score(shimmer_score),
                )
            )

    if hnr is not None:
        hnr_score = _score_with_floor(hnr, floor=15.0, tolerance=12.0)
        if hnr_score is not None:
            sub_scores.append(hnr_score)
            metrics.append(
                MetricDetail(
                    key="hnr",
                    label="Voice clarity (HNR)",
                    value=round(hnr, 2),
                    display_value=f"{hnr:.1f} dB",
                    unit="dB",
                    target="≥ 15 dB",
                    status=_status_for_score(hnr_score),
                )
            )

    if not sub_scores:
        return None

    score = sum(sub_scores) / len(sub_scores)
    rationale = "Voice quality metrics stay within healthy ranges."
    if coach_item and coach_item.rationale:
        rationale = f"{rationale} {coach_item.rationale}"

    return ScoreDimension(
        key="clarity",
        label="Clarity",
        score=score,
        grade=_grade_for_score(score),
        rationale=rationale,
        metrics=metrics,
    )


def _variety_dimension(
    features: Optional[FeaturesPayload],
    coach_item: Optional[ScoreItem],
) -> Optional[ScoreDimension]:
    if not features:
        return None

    pitch_range = None
    if features.opensmile and features.opensmile.pitch_semitone_range is not None:
        pitch_range = features.opensmile.pitch_semitone_range
    elif features.librosa and features.librosa.pitch_semitone_range is not None:
        pitch_range = features.librosa.pitch_semitone_range

    if pitch_range is None:
        return None

    score = _score_with_floor(pitch_range, floor=4.0, tolerance=6.0)
    if score is None:
        return None

    rationale = (
        f"Pitch range covered {pitch_range:.1f} semitones "
        "(target ≥4 for expressive variation)."
    )
    if coach_item and coach_item.rationale:
        rationale = f"{rationale} {coach_item.rationale}"

    return ScoreDimension(
        key="variety",
        label="Vocal variety",
        score=score,
        grade=_grade_for_score(score),
        rationale=rationale,
        metrics=[
            MetricDetail(
                key="pitch_range",
                label="Pitch range",
                value=round(pitch_range, 2),
                display_value=f"{pitch_range:.1f} semitones",
                unit="semitones",
                target="≥ 4",
                status=_status_for_score(score),
            )
        ],
    )


def _resolve_duration(
    features: Optional[FeaturesPayload],
    duration_seconds: Optional[float],
    *,
    words: Optional[List[Dict[str, Any]]] = None,
) -> Optional[float]:
    candidates: List[Optional[float]] = []
    if features:
        if features.opensmile and features.opensmile.duration_s:
            candidates.append(features.opensmile.duration_s)
        if features.librosa and features.librosa.duration_s:
            candidates.append(features.librosa.duration_s)
    candidates.append(duration_seconds)
    if words:
        candidates.append(_duration_from_words(words))

    for value in candidates:
        if value and value > 0:
            return float(value)
    return None


def _estimate_wpm(
    words: List[Dict[str, Any]],
    duration_seconds: Optional[float],
) -> Optional[float]:
    if not words:
        return None
    duration = duration_seconds or _duration_from_words(words)
    if not duration or duration <= 0:
        return None
    duration_minutes = duration / 60.0
    if duration_minutes <= 0:
        return None
    return float(len(words)) / duration_minutes


def _duration_from_words(words: List[Dict[str, Any]]) -> Optional[float]:
    if not words:
        return None
    start = words[0].get("start")
    end = words[-1].get("end")
    if start is None or end is None:
        return None
    return float(end) - float(start)


FILLER_WORDS = {
    "um",
    "uh",
    "uhh",
    "umm",
    "erm",
    "er",
    "hmm",
    "like",
    "actually",
    "basically",
    "literally",
    "youknow",
    "you-know",
    "sorta",
    "kinda",
}


def _count_filler_words(words: List[Dict[str, Any]]) -> int:
    count = 0
    for word in words:
        token = str(word.get("word", "")).strip().lower().replace(" ", "")
        if token in FILLER_WORDS:
            count += 1
    return count


def _score_in_range(
    value: Optional[float],
    *,
    lower: float,
    upper: float,
    tolerance: float,
) -> Optional[float]:
    if value is None:
        return None
    if lower <= value <= upper:
        return 100.0
    delta = lower - value if value < lower else value - upper
    normalized = min(1.0, delta / tolerance) if tolerance > 0 else 1.0
    return max(0.0, 100.0 * (1.0 - normalized))


def _score_with_ceiling(
    value: Optional[float],
    *,
    ceiling: float,
    tolerance: float,
) -> Optional[float]:
    if value is None:
        return None
    if value <= ceiling:
        return 100.0
    normalized = min(1.0, (value - ceiling) / tolerance) if tolerance > 0 else 1.0
    return max(0.0, 100.0 * (1.0 - normalized))


def _score_with_floor(
    value: Optional[float],
    *,
    floor: float,
    tolerance: float,
) -> Optional[float]:
    if value is None:
        return None
    if value >= floor:
        return 100.0
    normalized = min(1.0, (floor - value) / tolerance) if tolerance > 0 else 1.0
    return max(0.0, 100.0 * (1.0 - normalized))


def _grade_for_score(score: float) -> str:
    if score >= 97:
        return "A+"
    if score >= 90:
        return "A"
    if score >= 80:
        return "B"
    if score >= 70:
        return "C"
    if score >= 60:
        return "D"
    return "F"


def _status_for_score(score: float) -> str:
    if score >= 80:
        return "good"
    if score >= 60:
        return "warn"
    return "risk"


def _slugify(value: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", value).strip("-").lower()
    return slug
