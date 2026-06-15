from typing import Dict, Any, Optional, List, Union
from pydantic import BaseModel, Field


class OpenSMILEFunctionals(BaseModel):
    name: str = Field(description="Function name")
    value: Union[int, float, str] = Field(description="Function value")


class AudioFeatureSummary(BaseModel):
    """Summary of audio features extracted from OpenSMILE or librosa."""

    duration_s: float = Field(description="Audio duration in seconds")
    rms_mean: float = Field(description="Root mean square energy (mean)")
    rms_std: Optional[float] = Field(None, description="RMS energy standard deviation")
    pitch_semitone_mean: Optional[float] = Field(
        None, description="Mean pitch in semitones from 27.5Hz"
    )
    pitch_semitone_range: Optional[float] = Field(
        None, description="Pitch range in semitones"
    )
    voiced_ratio: Optional[float] = Field(None, description="Fraction of voiced frames")
    loudness_mean: Optional[float] = Field(None, description="Mean loudness")
    loudness_std: Optional[float] = Field(
        None, description="Loudness standard deviation"
    )
    spectral_flux_mean: Optional[float] = Field(None, description="Mean spectral flux")
    spectral_flux_std: Optional[float] = Field(
        None, description="Spectral flux standard deviation"
    )
    clipping_ratio: float = Field(description="Fraction of clipped samples")
    # Voice quality (if available)
    jitter_local: Optional[float] = Field(None, description="Local jitter")
    shimmer_local: Optional[float] = Field(None, description="Local shimmer")
    hnr: Optional[float] = Field(None, description="Harmonics-to-noise ratio")
    functionals: List[OpenSMILEFunctionals] = Field(
        default_factory=list, description="OpenSMILE functionals"
    )


class AudioTimeseries(BaseModel):
    """Time-series audio features for detailed analysis."""

    time_s: List[float] = Field(description="Time stamps in seconds")
    pitch_semitone: Optional[List[float]] = Field(
        None, description="Pitch in semitones over time"
    )
    loudness: Optional[List[float]] = Field(None, description="Loudness over time")
    rms_energy: Optional[List[float]] = Field(None, description="RMS energy over time")
    spectral_flux: Optional[List[float]] = Field(
        None, description="Spectral flux over time"
    )


class AudioExtractionBackend(BaseModel):
    """Backend metadata for audio feature extraction."""

    key: str = Field(
        description="Backend key. e.g. 'engine', 'sample_rate', 'frame_ms', 'aggressiveness', 'min_speech_ms'"
    )
    value: Union[int, float, str] = Field(
        description="Backend value. e.g. 'opensmile', 16000, 30, 2, 200"
    )


class AudioFeatureExtractionResult(BaseModel):
    """Complete result from audio feature extraction."""

    summary: AudioFeatureSummary = Field(description="Summary features")
    timeseries: AudioTimeseries = Field(description="Time-series features")
    backend: List[AudioExtractionBackend] = Field(
        description="Backend metadata",
        default_factory=list,
    )


class LoudnessMetrics(BaseModel):
    """LUFS-based loudness metrics."""

    lufs_integrated: Optional[float] = Field(None, description="Integrated LUFS")
    lufs_short_term_mean: Optional[float] = Field(
        None, description="Mean short-term LUFS"
    )
    loudness_range: Optional[float] = Field(None, description="Loudness range (LU)")
    sample_rate: Optional[int] = Field(
        None, description="Sample rate used for measurement"
    )


class FillerBurst(BaseModel):
    start: float = Field(description="Start time in seconds")
    end: float = Field(description="End time in seconds")
    count: int = Field(description="Number of fillers in the window")


class LongPause(BaseModel):
    start: float = Field(description="Silence start time in seconds")
    end: float = Field(description="Silence end time in seconds")
    gap: float = Field(description="Silence duration in seconds")


class TranscriptWord(BaseModel):
    """Word-level transcript item with timing and confidence."""

    word: str = Field(description="Word text")
    start: float = Field(description="Word start time in seconds")
    end: float = Field(description="Word end time in seconds")
    confidence: Optional[float] = Field(None, description="ASR confidence (0-1)")


class VADSegment(BaseModel):
    start: float = Field(description="Segment start time in seconds")
    end: float = Field(description="Segment end time in seconds")
    duration: float = Field(description="Segment duration in seconds")


class FeaturesPayload(BaseModel):
    wpm: float = Field(description="Words per minute over speaking time")
    filler_bursts: List[FillerBurst] = Field(
        default_factory=list, description="Clusters of fillers"
    )
    long_pauses: List[LongPause] = Field(
        default_factory=list, description="Detected long pauses"
    )
    opensmile: AudioFeatureSummary = Field(description="OpenSMILE summary")
    librosa: AudioFeatureSummary = Field(description="Librosa summary")
    vad: List[VADSegment] = Field(
        default_factory=list,
        description="Speech segments",
    )
    loudness: Optional[LoudnessMetrics] = Field(None, description="LUFS metrics")
    parselmouth: Optional["ParselmouthMetrics"] = Field(
        None, description="Voice quality and formant metrics from Praat/Parselmouth"
    )
    fillers_llm: Optional["FillerAnalysis"] = Field(
        None, description="LLM-derived filler occurrences and bursts"
    )
    structure: Optional["StructureInsights"] = Field(
        None,
        description="LLM-derived structure insights (opening, transitions, ending)",
    )


class ParselmouthMetrics(BaseModel):
    """Voice quality and formant metrics from Praat/Parselmouth."""

    sample_rate: Optional[int] = Field(None, description="Sample rate used")
    jitter_local: Optional[float] = Field(None, description="Local jitter (fraction)")
    shimmer_local: Optional[float] = Field(None, description="Local shimmer (fraction)")
    hnr_db: Optional[float] = Field(None, description="Harmonics-to-noise ratio (dB)")
    voiced_frame_ratio: Optional[float] = Field(
        None, description="Fraction of frames detected as voiced"
    )
    f1_mean_hz: Optional[float] = Field(None, description="Mean F1 across time (Hz)")
    f1_std_hz: Optional[float] = Field(None, description="StdDev F1 across time (Hz)")
    f2_mean_hz: Optional[float] = Field(None, description="Mean F2 across time (Hz)")
    f2_std_hz: Optional[float] = Field(None, description="StdDev F2 across time (Hz)")
    f3_mean_hz: Optional[float] = Field(None, description="Mean F3 across time (Hz)")
    f3_std_hz: Optional[float] = Field(None, description="StdDev F3 across time (Hz)")
    pitch_semitone_mean: Optional[float] = Field(
        None,
        description=(
            "Mean F0 in semitones from 27.5 Hz, computed from voiced frames only. "
            "Used as a fallback when openSMILE's eGeMAPS pitch values are unavailable."
        ),
    )
    pitch_semitone_range: Optional[float] = Field(
        None,
        description=(
            "P90 range (95th - 5th percentile) of F0 in semitones from 27.5 Hz, "
            "voiced frames only. Fallback for openSMILE pitch_semitone_range."
        ),
    )


class FillerOccurrence(BaseModel):
    start: float = Field(description="Start time in seconds")
    end: float = Field(description="End time in seconds")
    word: str = Field(description="The filler word")
    confidence: Optional[float] = Field(
        None, description="Optional confidence or heuristic score"
    )


class FillerAnalysis(BaseModel):
    total_count: int = Field(description="Total number of fillers")
    rate_per_min: float = Field(description="Fillers per minute")
    occurrences: List[FillerOccurrence] = Field(
        default_factory=list, description="All occurrences"
    )
    bursts: List[FillerBurst] = Field(
        default_factory=list, description="Clustered bursts of fillers"
    )


class TransitionCue(BaseModel):
    at: float = Field(description="Approximate time in seconds")
    note: str = Field(description="What the transition does or needs")


class StructureInsights(BaseModel):
    opening_summary: str = Field(description="How strong/clear the opening was")
    transitions: List[TransitionCue] = Field(
        default_factory=list, description="Key transitions with notes"
    )
    ending_summary: str = Field(description="How strong the close/CTA was")
    overall_structure: str = Field(description="One-paragraph structural assessment")
    filler_commentary: str = Field(
        description="Plain-English commentary on fillers and how to handle them"
    )


# Add optional LLM-derived structure insights to payload
FeaturesPayload.model_rebuild()


class VADResult(BaseModel):
    segments: List[VADSegment] = Field(
        default_factory=list, description="Detected speech segments"
    )
    speech_ratio: float = Field(description="Portion of audio with speech (0-1)")
    num_segments: int = Field(description="Number of speech segments")
    total_speech_duration: float = Field(
        description="Total duration of detected speech (s)"
    )
    total_silence_duration: float = Field(
        description="Total duration of detected silence (s)"
    )
    sample_rate: int = Field(description="Processing sample rate (Hz)")
    frame_ms: int = Field(description="Frame size in milliseconds")
    backend: str = Field(
        description="VAD backend used: 'webrtcvad' or 'energy_fallback'"
    )


class StructureResponse(BaseModel):
    structure: StructureInsights
    fillers: FillerAnalysis
