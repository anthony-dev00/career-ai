"""Hint generation helpers for interaction scenes."""

from __future__ import annotations

import json
from loguru import logger
import os

from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from lib.common.genai import with_llm_span
from lib.common.openai import OpenAIClient, OpenAIMessage
from lib.common.source_modules import WORK_SIM_SCENE_INTERACTION_HINTS_LIVE

from ..persistence.turn_repo import mark_hint_provided_for_agent_turn
from .objectives import build_hint_objective_entries

class ParsedInteractionHints(BaseModel):
    focus_objective_id: str | None = None
    hints: list[str] = Field(min_length=2, max_length=3)


HINTS_SYSTEM_PROMPT = """You are a silent strategy coach for a live role-play question-and-answer session.
- Return 2-3 concise hints (8-16 words each).
- Focus on the earliest unfinished objective.
- Keep hints coaching-oriented, not spoonfed answer scripts.
- Output valid JSON matching the hints schema exactly."""


def _history_to_lines(history: list[dict]) -> str:
    lines: list[str] = []
    for entry in history:
        role = entry.get("role") or "user"
        content = (entry.get("content") or "").strip()
        if not content:
            continue
        lines.append(f"{role}: {content}")
    return "\n".join(lines)


def _prompt_content(content, description_context: str | None) -> str:
    objectives = "\n".join(
        [
            f"- {obj.id}: {obj.label}"
            + (f" ({obj.description})" if obj.description else "")
            + (
                f" [completion signal: {obj.completionSignal}]"
                if obj.completionSignal
                else ""
            )
            for obj in content.objectives
        ]
    )
    rubric = "\n".join(
        [
            f"- {item.key}: weight {item.weight} ({item.description})"
            for item in content.rubric
        ]
    )
    scenario = "\n".join(
        [
            line
            for line in [
                content.briefingOpening.strip() if content.briefingOpening else None,
                f"Summary: {content.briefingSummary.strip()}"
                if content.briefingSummary
                else None,
                f"Setting: {content.briefingSetting.strip()}"
                if content.briefingSetting
                else None,
            ]
            if line
        ]
    )
    blocks = [
        f"Persona: {content.personaName}",
        f"Role: {content.personaRole or 'N/A'}",
        f"Style: {content.personaStyle or 'neutral supportive'}",
        f"Scenario:\n{scenario}" if scenario else None,
        (
            f"Description context (source of truth):\n{description_context.strip()}"
            if description_context and description_context.strip()
            else None
        ),
        f"Objectives:\n{objectives}" if objectives else None,
        f"Rubric:\n{rubric}" if rubric else None,
    ]
    return "\n\n".join([block for block in blocks if block])


def _openai_client() -> OpenAIClient:
    return OpenAIClient(
        model=os.getenv("OPENAI_HINTS_MODEL", os.getenv("OPENAI_FAST_MODEL", "gpt-5-nano"))
    )


def _extract_parsed(response) -> ParsedInteractionHints:
    parsed = getattr(response, "output_parsed", None)
    if parsed is not None:
        if isinstance(parsed, ParsedInteractionHints):
            return parsed
        return ParsedInteractionHints.model_validate(parsed)

    output_text = getattr(response, "output_text", None)
    if output_text:
        return ParsedInteractionHints.model_validate_json(output_text)
    raise RuntimeError("OpenAI structured response missing parsed hints payload")


async def _generate_interaction_hints(
    *,
    content,
    description_context: str | None,
    objectives: list[dict],
    history: list[dict],
    remaining_turns: int,
    organization_id: str | None = None,
    user_id: str | None = None,
    session_id: str | None = None,
) -> ParsedInteractionHints | None:
    if not objectives:
        return None

    client = _openai_client()
    async with with_llm_span(
        system="openai",
        model=client.model,
        operation="chat",
        tenant_id=organization_id,
        user_id=user_id,
        prompt_template="interaction-hints-v1",
        source_module=WORK_SIM_SCENE_INTERACTION_HINTS_LIVE,
        source_type="interaction_conversation_session",
        source_id=session_id,
    ) as span_result:
        response = await client.response_structured(
            messages=OpenAIMessage(
                system_message=HINTS_SYSTEM_PROMPT,
                user_message=(
                    f"{_prompt_content(content, description_context)}\n\n"
                    f"Objectives state:\n{json.dumps(objectives, ensure_ascii=True)}\n\n"
                    f"Remaining turns: {remaining_turns}\n\n"
                    f"Conversation history:\n{_history_to_lines(history) or '(empty)'}"
                ),
            ),
            response_format=ParsedInteractionHints,
        )
        usage = getattr(response, "usage", None)
        if usage is not None:
            input_tokens = getattr(usage, "input_tokens", None) or getattr(
                usage, "prompt_tokens", None
            )
            output_tokens = getattr(usage, "output_tokens", None) or getattr(
                usage, "completion_tokens", None
            )
            if isinstance(input_tokens, int):
                span_result["input_tokens"] = input_tokens
            if isinstance(output_tokens, int):
                span_result["output_tokens"] = output_tokens
    parsed = _extract_parsed(response)
    cleaned = [
        " ".join(hint.split()).strip()
        for hint in parsed.hints
        if isinstance(hint, str) and hint.strip()
    ][:3]
    if len(cleaned) < 2:
        return None
    parsed.hints = cleaned
    return parsed


async def generate_hint_payload(
    *,
    session_row,
    content,
    history_for_model: list[dict],
    agent_turn_sequence: int,
    description_context_markdown: str | None,
) -> dict | None:
    objective_entries = build_hint_objective_entries(
        objectives=[obj.model_dump(mode="json") for obj in content.objectives],
        objective_state=session_row.objective_state or {},
    )
    pending = [entry for entry in objective_entries if entry["status"] != "completed"]
    if not pending:
        return None

    try:
        generated = await _generate_interaction_hints(
            content=content,
            description_context=description_context_markdown,
            objectives=objective_entries,
            history=history_for_model,
            remaining_turns=max(session_row.max_turns - agent_turn_sequence, 0),
            organization_id=getattr(session_row, "organization_id", None),
            user_id=getattr(session_row, "user_id", None),
            session_id=getattr(session_row, "id", None),
        )
    except Exception:
        logger.exception(
            "Failed to generate hints for interaction session {}", session_row.id
        )
        return None

    if not generated or not generated.hints:
        return None

    focus_objective_id = generated.focus_objective_id
    if focus_objective_id and not any(
        entry["key"] == focus_objective_id for entry in pending
    ):
        focus_objective_id = pending[0]["key"]
    if focus_objective_id is None and pending:
        focus_objective_id = pending[0]["key"]

    return {
        "type": "hint",
        "text": generated.hints[0],
        "items": generated.hints,
        "focusObjectiveId": focus_objective_id,
        "stage": "agent",
        "turnSequence": agent_turn_sequence,
    }


async def mark_hint_emitted(
    *,
    db: AsyncSession,
    session_id: str,
    sequence: int,
) -> None:
    try:
        await mark_hint_provided_for_agent_turn(
            db,
            session_id=session_id,
            sequence=sequence,
        )
    except Exception:
        logger.exception(
            "Failed to mark hint_provided for session {} turn {}",
            session_id,
            sequence,
        )
