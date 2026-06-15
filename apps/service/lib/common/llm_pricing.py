"""Versioned LLM pricing table (Python mirror of packages/logger/src/llm-pricing.ts).

Pricing is keyed by model name; each model has a list of PricingEntry,
one per pricing change. Historical events use the entry effective at the
event time so retroactive cost analysis stays correct when prices change.

To update a price: APPEND a new entry to the model's `versions` list.
NEVER mutate an existing entry — past data depends on entries staying stable.

To add a new model: add a top-level key with one initial PricingEntry.

Keep this file in lockstep with the Node-side `llm-pricing.ts`. Same model
entries, same effectiveFrom dates, same per-1k-token rates.
"""

from __future__ import annotations

import datetime as _dt
from dataclasses import dataclass
from typing import Literal, Optional

Provider = Literal["openai", "anthropic", "google", "fal"]


@dataclass(frozen=True)
class PricingEntry:
    # ISO date "YYYY-MM-DD"; entry applies to LLM calls at-or-after this date
    # until the next entry.
    effective_from: str
    # USD per 1000 input tokens.
    input_per_1k_tokens: float
    # USD per 1000 output tokens.
    output_per_1k_tokens: float
    # Optional: per-1k-token rate for cached prompts (OpenAI prompt-caching,
    # Anthropic).
    cached_input_per_1k_tokens: Optional[float] = None


@dataclass(frozen=True)
class ModelPricing:
    provider: Provider
    versions: tuple[PricingEntry, ...]  # any order; read_price_at sorts internally


PRICING_TABLE: dict[str, ModelPricing] = {
    "gpt-5": ModelPricing(
        provider="openai",
        versions=(
            PricingEntry(
                effective_from="2026-01-01",
                input_per_1k_tokens=0.005,
                output_per_1k_tokens=0.015,
            ),
        ),
    ),
    "gpt-5-mini": ModelPricing(
        provider="openai",
        versions=(
            PricingEntry(
                effective_from="2026-01-01",
                input_per_1k_tokens=0.00015,
                output_per_1k_tokens=0.0006,
            ),
            # 2026-05-04 — refreshed to latest published Pay-As-You-Go
            # ceiling ($0.25/M input, $2.00/M output). Pessimistic on cost
            # estimates; matches packages/logger/src/llm-pricing.ts.
            PricingEntry(
                effective_from="2026-05-04",
                input_per_1k_tokens=0.00025,
                output_per_1k_tokens=0.002,
            ),
        ),
    ),
    "claude-sonnet-4-6": ModelPricing(
        provider="anthropic",
        versions=(
            PricingEntry(
                effective_from="2026-02-01",
                input_per_1k_tokens=0.003,
                output_per_1k_tokens=0.015,
            ),
        ),
    ),
    "claude-opus-4-7": ModelPricing(
        provider="anthropic",
        versions=(
            PricingEntry(
                effective_from="2026-04-01",
                input_per_1k_tokens=0.015,
                output_per_1k_tokens=0.075,
            ),
        ),
    ),
    "text-embedding-3-large": ModelPricing(
        provider="openai",
        versions=(
            PricingEntry(
                effective_from="2026-01-01",
                input_per_1k_tokens=0.00013,
                output_per_1k_tokens=0,
            ),
        ),
    ),
}


@dataclass(frozen=True)
class ResolvedPrice:
    entry: PricingEntry
    provider: Provider


def _parse_iso_date(value: str) -> _dt.datetime:
    """Parse ISO YYYY-MM-DD as a naive UTC datetime at 00:00."""
    return _dt.datetime.fromisoformat(value).replace(tzinfo=_dt.timezone.utc)


def _coerce_to_aware(at: _dt.datetime) -> _dt.datetime:
    """OTel span end timestamps may arrive naive — normalize to UTC for compare."""
    if at.tzinfo is None:
        return at.replace(tzinfo=_dt.timezone.utc)
    return at


def read_price_at(model: str, at: _dt.datetime) -> Optional[ResolvedPrice]:
    """Return the pricing entry effective at `at` for the given model.

    Returns None if model is unknown or no entry covers that timestamp
    (i.e. all entries have effective_from > at).
    """
    pricing = PRICING_TABLE.get(model)
    if pricing is None:
        return None

    at_utc = _coerce_to_aware(at)
    # Newest-first: pick the first entry with effective_from <= at.
    sorted_versions = sorted(
        pricing.versions,
        key=lambda v: _parse_iso_date(v.effective_from),
        reverse=True,
    )
    for entry in sorted_versions:
        if _parse_iso_date(entry.effective_from) <= at_utc:
            return ResolvedPrice(entry=entry, provider=pricing.provider)
    return None


@dataclass(frozen=True)
class CostResult:
    usd: float
    price: ResolvedPrice


def compute_cost_usd(
    model: str,
    input_tokens: int,
    output_tokens: int,
    at: Optional[_dt.datetime] = None,
) -> Optional[CostResult]:
    """Compute USD cost for a single LLM request.

    Returns None if pricing isn't resolvable (caller decides whether to log).
    """
    when = at if at is not None else _dt.datetime.now(_dt.timezone.utc)
    price = read_price_at(model, when)
    if price is None:
        return None
    usd = (
        (input_tokens / 1000.0) * price.entry.input_per_1k_tokens
        + (output_tokens / 1000.0) * price.entry.output_per_1k_tokens
    )
    return CostResult(usd=usd, price=price)
