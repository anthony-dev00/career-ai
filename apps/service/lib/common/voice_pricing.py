"""Versioned pricing table for voice-provider infrastructure costs.

Mirrors `llm_pricing.py` shape but for non-LLM voice services. Each
provider has its own unit (characters, seconds, minutes, tokens) so the
PricingEntry shape carries unit metadata.

To update a price: APPEND a new entry. NEVER mutate existing entries —
historical cost data depends on entries staying stable.
"""

from __future__ import annotations

import datetime as _dt
from dataclasses import dataclass
from typing import Dict, List, Literal, Optional

VoiceProvider = Literal[
    "elevenlabs",        # ElevenLabs TTS — per-character billing.
    "elevenlabs_agent",  # ElevenLabs Conversational AI Agents — per-minute. Used by apps/web interview path (NOT the LiveKit voice worker).
    "deepgram",          # Deepgram streaming STT — per-second billing.
    "livekit",           # LiveKit Cloud WebRTC — per-minute infra only (NOT agent sessions; we run our own agent in Python).
    "openai",            # OpenAI standard chat completions consumed inside voice sessions.
]
VoiceUnit = Literal["characters", "seconds", "minutes", "input_tokens", "output_tokens"]


@dataclass(frozen=True)
class VoicePricingEntry:
    effective_from: str  # "YYYY-MM-DD"
    unit: VoiceUnit
    usd_per_unit: float
    # Optional: secondary unit for providers billed on multiple axes (e.g. realtime has input + output).
    secondary_unit: Optional[VoiceUnit] = None
    secondary_usd_per_unit: Optional[float] = None


@dataclass(frozen=True)
class ResolvedVoicePrice:
    entry: VoicePricingEntry
    provider: VoiceProvider


# Worst-case (upper-bound) rates for cost estimation.
#
# Rationale: pessimistic on cost so spend forecasts never undershoot reality.
# Each entry uses the HIGHEST published Pay-As-You-Go-tier rate per provider,
# not the discounted volume tier we'd negotiate at scale. Append (don't
# mutate) when actual contracts settle.
#
# 2026-05-04 refresh sourced from:
#   - ElevenLabs Multilingual v2 API rate ($0.12 / 1k chars).
#   - Deepgram Nova-3 Multilingual streaming undiscounted ($0.0092 / min).
#   - LiveKit Cloud agent session minutes ($0.01 / min) — higher than the
#     $0.0005 WebRTC overage; we run agent sessions, not bare WebRTC.
#   - OpenAI standard chat tokens — see `llm_pricing.py` for the canonical
#     per-model rates. The `openai` voice entry mirrors `gpt-5-mini` since
#     the current voice agent uses chat completions (livekit.plugins.openai
#     LLM constructor), not the Realtime API.
VOICE_PRICING_TABLE: Dict[VoiceProvider, List[VoicePricingEntry]] = {
    "elevenlabs": [
        # Initial Flash v2.5 estimate ($0.05 / 1k chars).
        VoicePricingEntry(
            effective_from="2026-01-01",
            unit="characters",
            usd_per_unit=0.00005,
        ),
        # 2026-05-04 — refreshed worst-case to Multilingual v2 API rate
        # ($0.12 / 1k chars). If we lock voiceModelId to Flash-only, lower
        # this in a future entry.
        VoicePricingEntry(
            effective_from="2026-05-04",
            unit="characters",
            usd_per_unit=0.00012,
        ),
    ],
    "deepgram": [
        # Initial Nova-3 monolingual discounted ($0.0043 / minute).
        VoicePricingEntry(
            effective_from="2026-01-01",
            unit="seconds",
            usd_per_unit=0.0000717,
        ),
        # 2026-05-04 — refreshed worst-case to Nova-3 Multilingual streaming
        # at the undiscounted Pay-As-You-Go rate ($0.0092 / min →
        # ~$0.0001533 / sec).
        VoicePricingEntry(
            effective_from="2026-05-04",
            unit="seconds",
            usd_per_unit=0.0001533,
        ),
    ],
    "livekit": [
        # Initial estimate ($0.0023 / min).
        VoicePricingEntry(
            effective_from="2026-01-01",
            unit="minutes",
            usd_per_unit=0.0023,
        ),
        # 2026-05-04 — corrected: we use LiveKit purely as WebRTC infra
        # (we run our OWN Python agent on top via apps/service/lib/voice
        # /work_simulations/interaction_scene/livekit/worker_entrypoint.py).
        # Billed under the WebRTC SKU, NOT agent sessions. Worst-case
        # overage rate is $0.0005 / min (Ship tier overage, the highest
        # published WebRTC rate). The agent-session $0.01/min SKU does
        # not apply.
        VoicePricingEntry(
            effective_from="2026-05-04",
            unit="minutes",
            usd_per_unit=0.0005,
        ),
    ],
    "elevenlabs_agent": [
        # ElevenLabs Conversational AI Agents — per-minute, separate from
        # ElevenLabs TTS billing. Used by the interview path
        # (apps/web/src/components/interview/InterviewSessionClient.tsx,
        # via @elevenlabs/react useConversation). LiveKit-based work-sim
        # interactions do NOT go through this product — they run our own
        # Python LiveKit agent.
        #
        # Tiers (2026):
        #   Standard ($0.08/min): gpt-3.5-turbo + Multilingual v2
        #   Turbo    ($0.10/min): gpt-4o-mini + Flash v2
        #   Premium  ($0.12/min): gpt-4o + Flash v2.5 (most likely our tier)
        # Burst pricing (2x base) caps Premium at $0.24/min. We use
        # $0.16/min as worst-case (Premium × ~1.33 buffer for LLM passthrough,
        # which ElevenLabs charges 10-30% on top of the per-minute rate).
        VoicePricingEntry(
            effective_from="2026-05-04",
            unit="minutes",
            usd_per_unit=0.16,
        ),
    ],
    "openai": [
        # Voice agent's LLM portion uses standard chat completions (the
        # _build_openai_llm in worker_entrypoint.py constructs an
        # `openai.LLM(model=...)` — NOT the Realtime API). Token counts
        # captured via livekit_metrics.UsageCollector get binned here.
        # Worst-case rates mirror gpt-5 (the slower/larger model) at
        # Pay-As-You-Go: $1.25/M input, $10/M output.
        VoicePricingEntry(
            effective_from="2026-05-04",
            unit="input_tokens",
            usd_per_unit=1.25 / 1_000_000,
            secondary_unit="output_tokens",
            secondary_usd_per_unit=10.0 / 1_000_000,
        ),
    ],
}


def _parse_iso_date(value: str) -> _dt.datetime:
    """Parse ISO YYYY-MM-DD as a UTC-aware datetime at 00:00."""
    return _dt.datetime.fromisoformat(value).replace(tzinfo=_dt.timezone.utc)


def _coerce_to_aware(at: _dt.datetime) -> _dt.datetime:
    if at.tzinfo is None:
        return at.replace(tzinfo=_dt.timezone.utc)
    return at


def read_voice_price_at(
    provider: VoiceProvider, at: _dt.datetime
) -> Optional[ResolvedVoicePrice]:
    """Return the entry effective at `at` for the given provider, else None."""
    entries = VOICE_PRICING_TABLE.get(provider)
    if not entries:
        return None
    at_utc = _coerce_to_aware(at)
    sorted_entries = sorted(
        entries,
        key=lambda e: _parse_iso_date(e.effective_from),
        reverse=True,
    )
    for entry in sorted_entries:
        if _parse_iso_date(entry.effective_from) <= at_utc:
            return ResolvedVoicePrice(entry=entry, provider=provider)
    return None


def compute_voice_cost_usd(
    provider: VoiceProvider,
    *,
    primary_units: float,
    secondary_units: Optional[float] = None,
    at: Optional[_dt.datetime] = None,
) -> Optional[tuple[float, ResolvedVoicePrice]]:
    """Compute USD for a voice-session usage record.

    `secondary_units` is consumed only when the entry has a `secondary_unit`
    set (e.g. openai_realtime, which prices input and output separately).
    """
    when = at if at is not None else _dt.datetime.now(_dt.timezone.utc)
    price = read_voice_price_at(provider, when)
    if price is None:
        return None
    usd = primary_units * price.entry.usd_per_unit
    if (
        price.entry.secondary_unit is not None
        and price.entry.secondary_usd_per_unit is not None
        and secondary_units is not None
    ):
        usd += secondary_units * price.entry.secondary_usd_per_unit
    return usd, price
