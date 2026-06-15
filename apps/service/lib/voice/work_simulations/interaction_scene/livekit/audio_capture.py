"""Turn-scoped audio capture buffers for user audio artifact persistence."""

from __future__ import annotations

import io
import wave
from dataclasses import dataclass, field


@dataclass(slots=True)
class TurnAudioBuffer:
    """Collect raw/encoded bytes for a single user turn until commit."""

    chunks: list[bytes] = field(default_factory=list)
    mime_type: str = "audio/webm"
    pcm_sample_rate: int | None = None
    pcm_num_channels: int | None = None

    def append(self, chunk: bytes) -> None:
        if chunk:
            self.chunks.append(chunk)

    def append_pcm_frame(
        self, pcm_bytes: bytes, *, sample_rate: int, num_channels: int
    ) -> None:
        if not pcm_bytes:
            return
        if self.pcm_sample_rate is None:
            self.pcm_sample_rate = sample_rate
        if self.pcm_num_channels is None:
            self.pcm_num_channels = num_channels
        if (
            self.pcm_sample_rate != sample_rate
            or self.pcm_num_channels != num_channels
        ):
            # Keep a single consistent stream layout per turn.
            raise ValueError(
                "PCM frame format changed within a single turn "
                f"({self.pcm_sample_rate}/{self.pcm_num_channels} -> {sample_rate}/{num_channels})"
            )
        self.append(pcm_bytes)

    def to_bytes(self) -> bytes:
        return b"".join(self.chunks)

    def to_audio_payload(self) -> tuple[bytes | None, str | None]:
        if not self.chunks:
            return None, None
        if self.pcm_sample_rate and self.pcm_num_channels:
            with io.BytesIO() as buffer:
                with wave.open(buffer, "wb") as wav:
                    wav.setnchannels(self.pcm_num_channels)
                    wav.setsampwidth(2)  # PCM16
                    wav.setframerate(self.pcm_sample_rate)
                    wav.writeframes(self.to_bytes())
                return buffer.getvalue(), "audio/wav"
        payload = self.to_bytes()
        return (payload if payload else None, self.mime_type)

    def clear(self) -> None:
        self.chunks.clear()


@dataclass(slots=True)
class AudioCaptureState:
    """
    Minimal capture state.

    The LiveKit runtime integration should feed encoded user audio chunks into
    `active_turn` and call `finalize_turn()` when the transcript is committed.
    """

    active_turn: TurnAudioBuffer | None = None

    def begin_turn(self, mime_type: str = "audio/webm") -> None:
        self.active_turn = TurnAudioBuffer(mime_type=mime_type)

    def append_chunk(self, chunk: bytes) -> None:
        if self.active_turn is None:
            self.begin_turn()
        self.active_turn.append(chunk)

    def append_pcm_frame(
        self, pcm_bytes: bytes, *, sample_rate: int, num_channels: int
    ) -> None:
        if self.active_turn is None:
            self.begin_turn(mime_type="audio/wav")
        self.active_turn.append_pcm_frame(
            pcm_bytes,
            sample_rate=sample_rate,
            num_channels=num_channels,
        )

    def finalize_turn(self) -> tuple[bytes | None, str | None]:
        if self.active_turn is None:
            return None, None
        payload, mime_type = self.active_turn.to_audio_payload()
        self.active_turn = None
        return (payload if payload else None, mime_type)

    def discard_turn(self) -> None:
        self.active_turn = None


@dataclass(slots=True)
class CompletedTurnAudio:
    payload: bytes
    mime_type: str


@dataclass(slots=True)
class TurnAudioCapture:
    """
    Turn-scoped PCM capture that can hold a completed payload until persistence
    is ready.
    """

    state: AudioCaptureState = field(default_factory=AudioCaptureState)
    completed: CompletedTurnAudio | None = None

    def begin(self, mime_type: str = "audio/wav") -> None:
        self.state.begin_turn(mime_type=mime_type)

    def append_pcm_frame(
        self, pcm_bytes: bytes, *, sample_rate: int, num_channels: int
    ) -> None:
        self.state.append_pcm_frame(
            pcm_bytes,
            sample_rate=sample_rate,
            num_channels=num_channels,
        )

    def finalize(self) -> CompletedTurnAudio | None:
        payload, mime_type = self.state.finalize_turn()
        if not payload or not mime_type:
            self.completed = None
            return None
        self.completed = CompletedTurnAudio(payload=payload, mime_type=mime_type)
        return self.completed

    def discard(self) -> None:
        self.state.discard_turn()
        self.completed = None

    def pop_completed(self) -> CompletedTurnAudio | None:
        completed = self.completed
        self.completed = None
        return completed
