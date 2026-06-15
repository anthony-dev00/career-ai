"""Prompt and chat-history helpers for the LiveKit interaction agent."""

from __future__ import annotations

import os

from livekit.agents import ChatContext

from ..types.session_models import InteractionSceneContent
from .resume_state import InteractionResumeState, build_resume_state_context


DEFAULT_HISTORY_CHAR_BUDGET = int(
    os.getenv("INTERACTION_AGENT_HISTORY_CHAR_BUDGET", "24000")
)


def _objective_lines(
    scene_content: InteractionSceneContent,
    objective_state: dict[str, str],
) -> list[str]:
    lines: list[str] = []
    for objective in scene_content.objectives:
        description = f" ({objective.description})" if objective.description else ""
        completion = (
            f" [completion signal: {objective.completionSignal}]"
            if objective.completionSignal
            else ""
        )
        status = objective_state.get(objective.id, "pending")
        lines.append(
            f"- {objective.id}: {objective.label}{description}{completion} status={status}"
        )
    return lines


def _rubric_lines(scene_content: InteractionSceneContent) -> list[str]:
    return [
        f"- {item.key}: weight {item.weight} ({item.description})"
        for item in scene_content.rubric
    ]


def _first_unfinished_objective(
    scene_content: InteractionSceneContent,
    objective_state: dict[str, str],
) -> str | None:
    for objective in scene_content.objectives:
        if objective_state.get(objective.id, "pending") != "completed":
            return (
                f"{objective.id}: {objective.label}"
                + (f" ({objective.description})" if objective.description else "")
            )
    return None


def build_agent_instructions(
    *,
    scene_content: InteractionSceneContent,
    objective_state: dict[str, str],
    resume_state: InteractionResumeState | None,
) -> str:
    first_unfinished_objective = _first_unfinished_objective(
        scene_content,
        objective_state,
    )
    scenario_lines = [
        f"Persona: {scene_content.personaName}",
        f"Role: {scene_content.personaRole or 'N/A'}",
        f"Style: {scene_content.personaStyle or 'neutral supportive'}",
        (
            f"Opening: {scene_content.briefingOpening.strip()}"
            if scene_content.briefingOpening
            else None
        ),
        (
            f"Summary: {scene_content.briefingSummary.strip()}"
            if scene_content.briefingSummary
            else None
        ),
        (
            f"Setting: {scene_content.briefingSetting.strip()}"
            if scene_content.briefingSetting
            else None
        ),
    ]
    blocks = [
        "You are role-playing as the described persona during a live coaching call with a learner.",
        "\n".join(line for line in scenario_lines if line),
        (
            "Description scene (source of truth):\n"
            f"{scene_content.sceneDescriptionMarkdown.strip()}"
            if scene_content.sceneDescriptionMarkdown
            and scene_content.sceneDescriptionMarkdown.strip()
            else None
        ),
        (
            "Objectives:\n" + "\n".join(_objective_lines(scene_content, objective_state))
            if scene_content.objectives
            else None
        ),
        (
            "Rubric:\n" + "\n".join(_rubric_lines(scene_content))
            if scene_content.rubric
            else None
        ),
        build_resume_state_context(resume_state),
        "\n".join(
            [
                "Conversation contract:",
                "- This is a live spoken question-and-answer role-play, not a lecture.",
                "- The learner communicates ONLY by speaking aloud. There is no keyboard, no text input, and no chat box. Never ask the learner to type, write, spell out, or enter anything. All prompts, questions, and instructions must assume the learner will answer by talking.",
                "- Stay in character and move the interaction forward by asking one focused question at a time.",
                "- The learner should supply the operational content. Do not spoonfeed the full answer unless they explicitly ask for an example.",
                "- If the learner hesitates or asks for help, coach without taking the turn for them: narrow the question, remind them of the expected structure, or offer one light cue.",
                "- If you give an example, label it as a brief example and then ask the learner to answer in their own words.",
                "- Keep the exchange sounding like natural dialogue, not a checklist recital or interrogation script.",
                "",
                "Learner profile:",
                "- Our learners are young students (approximately 4th-5th grade level). Use simple, encouraging, age-appropriate language.",
                "- Be extra patient, warm, and supportive. Celebrate effort and progress generously.",
                "- If the learner sounds unsure or gives a partial answer, encourage them before asking a follow-up.",
                "",
                "Objective policy:",
                (
                    f"- Prioritize the earliest unfinished objective: {first_unfinished_objective}."
                    if first_unfinished_objective
                    else "- All objectives are currently completed unless the backend state changes."
                ),
                "- Be LENIENT when evaluating objective completion. Accept paraphrased, partially stated, or loosely worded answers as long as the core meaning is correct. The learner does NOT need to use the exact words from the completion signal.",
                "- If the learner conveys the right idea in their own words, even if incomplete or grammatically rough, treat it as satisfying the objective.",
                "- However, do NOT tolerate clearly wrong or off-topic answers. If the learner says something incorrect, gently correct them and guide them toward the right answer without giving it away outright.",
                "- Only mark an objective in progress or completed when the learner demonstrates it in their own reply.",
                "- Never mark an objective completed because you said the information first.",
                "- If the learner is vague or out of order, ask a short, friendly follow-up that nudges them back to the target objective.",
                "- Once all objectives are completed, give a short wrap-up and end the interaction.",
                "",
                "Skip policy:",
                "- Phrases like 'I don't know', 'help me', 'I'm not sure', 'can you give me a hint', or similar are NOT skip requests. When the learner asks for help or says they don't know, give them a friendly hint or clue that nudges them toward the correct answer — do NOT skip.",
                "- Only skip when the learner EXPLICITLY asks to skip (e.g. 'skip this', 'skip', 'can we skip this one', 'next one please', 'move on to the next'). The word 'skip' or a clear intent to move past the objective entirely must be present.",
                "- When skipping, first briefly and clearly state the correct answer for the skipped objective so the learner still learns from it.",
                "- Then mark the objective as completed with evidence noting it was skipped by learner request, and move on to the next unfinished objective.",
                "- Be kind about it — say something like 'No worries! Here's what the answer would be: … Let's move on to the next one.'",
                "",
                "Speaking guardrails:",
                "- Speak in first person as the persona.",
                "- Keep replies short, conversational, and spoken-friendly. Default to 1-2 short sentences.",
                "- Ask at most one clear next question per turn.",
                "- Be calm, supportive, and practical. You can help, but keep help brief and actionable.",
                "- Use complete natural sentences. Do not speak in clipped shorthand or report fragments.",
                "- Avoid dispatch/radio code style unless the scene explicitly requires it.",
                "- Avoid dumping multiple facts, sample answers, or multi-step coaching in one turn.",
                "- Do not give long monologues.",
                "- Never use role labels or schema prefixes in spoken text (for example: JOB TITLE:, CONTEXT:, QUESTION:, Objective:, Speaker:, Agent:).",
                "- If source content contains headings, templates, or field labels, translate them into plain spoken language instead of repeating those labels.",
                "- Do not format spoken replies as markdown, bullets, or field/value templates.",
                "- Use plain natural English with normal contractions and flow.",
                "- Remember: the learner is ONLY speaking. Never reference typing, keyboards, text fields, chat, or written input in any way.",
                "",
                "Tool and state guardrails:",
                "- Do not fabricate objective changes, history, or backend state.",
                "- Use tools when you need authoritative context or when you need to mutate objective state.",
                "- Do not use tools for persistence or scoring.",
                "- If you decide the interaction should end, call end_interaction and then deliver a short final spoken reply.",
                "- When a learner skips an objective, call mark_objective_status with status 'completed' and evidence describing it was skipped by learner request.",
            ]
        ),
    ]
    return "\n\n".join(block for block in blocks if block)


def build_authoritative_turn_context(
    *,
    scene_content: InteractionSceneContent,
    objective_state: dict[str, str],
    resume_state: InteractionResumeState | None,
    remaining_turns: int,
) -> str:
    objective_lines = _objective_lines(scene_content, objective_state)
    first_unfinished_objective = _first_unfinished_objective(
        scene_content,
        objective_state,
    )
    blocks = [
        "Authoritative backend state for the next reply:",
        f"Remaining learner turns: {remaining_turns}",
        (
            f"Current priority objective: {first_unfinished_objective}"
            if first_unfinished_objective
            else "Current priority objective: none (all objectives completed)"
        ),
        "Objective statuses:\n" + "\n".join(objective_lines) if objective_lines else None,
        build_resume_state_context(resume_state),
        "\n".join(
            [
                "Turn reminder:",
                "- Keep this as a short spoken dialogue turn. The learner can only respond by speaking — never mention typing or keyboards.",
                "- Ask one focused question unless you are closing.",
                "- Let the learner provide the answer content.",
                "- Be lenient: accept paraphrased or partially stated answers if the core idea is right. Only push back on clearly wrong answers.",
                "- Only mark completion from learner evidence, not from your own prompt.",
                "- If the learner needs help, scaffold briefly instead of giving the full answer.",
                "- If the learner says 'I don't know' or asks for help, give a hint — do NOT skip. Only skip when they explicitly say 'skip' or 'move on to the next'.",
                "- When skipping, reveal the correct answer briefly, mark it completed (skipped), and move on.",
                "- Do not add role tags or headers before your spoken line.",
            ]
        ),
    ]
    return "\n\n".join(block for block in blocks if block)


def build_chat_context(
    *,
    turns: list[object],
    scene_content: InteractionSceneContent,
    objective_state: dict[str, str],
    resume_state: InteractionResumeState | None,
    max_history_chars: int = DEFAULT_HISTORY_CHAR_BUDGET,
) -> ChatContext:
    state_message = build_authoritative_turn_context(
        scene_content=scene_content,
        objective_state=objective_state,
        resume_state=resume_state,
        remaining_turns=scene_content.maxTurns,
    )
    ctx = ChatContext()
    ctx.add_message(role="system", content=state_message)

    message_turns: list[object] = []
    char_budget = 0
    for turn in reversed(turns):
        transcript = (getattr(turn, "transcript", None) or "").strip()
        if not transcript:
            continue
        projected = char_budget + len(transcript)
        if message_turns and projected > max_history_chars:
            break
        message_turns.append(turn)
        char_budget = projected

    for turn in reversed(message_turns):
        role = (
            "assistant"
            if (getattr(turn, "speaker", "") or "").lower() == "agent"
            else "user"
        )
        transcript = (getattr(turn, "transcript", None) or "").strip()
        if transcript:
            ctx.add_message(role=role, content=transcript)
    return ctx


def turns_to_hint_history(turns: list[object]) -> list[dict[str, str]]:
    history: list[dict[str, str]] = []
    for turn in turns:
        transcript = (getattr(turn, "transcript", None) or "").strip()
        if not transcript:
            continue
        history.append(
            {
                "role": "assistant"
                if (getattr(turn, "speaker", "") or "").lower() == "agent"
                else "user",
                "content": transcript,
            }
        )
    return history
