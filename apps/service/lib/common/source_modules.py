"""Canonical taxonomy of `source_module` slugs written into CostEvent.

Python mirror of `packages/cost-sink/src/source-modules.ts`. Keep the
constants in lockstep with the Node side — admin dashboards and finance
queries depend on exact slug equality across services.

Slugs are lowercase, dot-separated, [feature].[sub-feature].[component].
"""

from __future__ import annotations

from typing import Literal

# Interview product
INTERVIEW_VOICE_ELEVENLABS_AGENT = "interview.voice.elevenlabs_agent"
INTERVIEW_SCORING = "interview.scoring"

# Work-simulation product — Mastra agents per scene type (Node-side)
WORK_SIM_AGENT_STRUCTURED = "work_sim.agent.structured"
WORK_SIM_SCENE_INTERACTION_LLM = "work_sim.scene.interaction.llm"
WORK_SIM_SCENE_INTERACTION_HINTS = "work_sim.scene.interaction.hints"
WORK_SIM_SCENE_INTERACTION_CONTEXT = "work_sim.scene.interaction.context"
WORK_SIM_SCENE_INTERACTION_SCORING_LIVE = "work_sim.scene.interaction.scoring_live"
WORK_SIM_SCENE_INTERACTION_HINTS_LIVE = "work_sim.scene.interaction.hints_live"
WORK_SIM_SCENE_CHOICE_LLM = "work_sim.scene.choice.llm"
WORK_SIM_SCENE_CLASSIFY_LLM = "work_sim.scene.classify.llm"
WORK_SIM_SCENE_DESCRIPTION_LLM = "work_sim.scene.description.llm"
WORK_SIM_SCENE_PLANNING_LLM = "work_sim.scene.planning.llm"
WORK_SIM_SCENE_IMAGE_SEARCH = "work_sim.scene.image_search"

# Work-simulation voice (LiveKit-hosted Python agent — service-owned)
WORK_SIM_VOICE_LIVEKIT_WEBRTC = "work_sim.voice.livekit_webrtc"
WORK_SIM_VOICE_DEEPGRAM_STT = "work_sim.voice.deepgram_stt"
WORK_SIM_VOICE_OPENAI_CHAT = "work_sim.voice.openai_chat"
WORK_SIM_VOICE_ELEVENLABS_TTS = "work_sim.voice.elevenlabs_tts"

# Curriculum product
CURRICULUM_LESSON = "curriculum.lesson"
CURRICULUM_QUIZ = "curriculum.quiz"
CURRICULUM_IMAGE_GEN = "curriculum.image_gen"
CURRICULUM_AI_EDIT_ELEMENT = "curriculum.ai_edit.element"
CURRICULUM_AI_EDIT_INLINE = "curriculum.ai_edit.inline"

# Embeddings (semantic search backbone)
EMBEDDING_CURRICULUM_SEARCH = "embedding.curriculum_search"

# Speech coaching
SPEECH_COACH = "speech.coach"
SPEECH_STRUCTURE = "speech.structure"

# CV builder
CV_BUILDER_SUGGEST = "cv.builder.suggest"

ServiceType = Literal[
    "llm",
    "voice",
    "tts",
    "stt",
    "webrtc",
    "embedding",
    "image_gen",
    "api",
]

UnitType = Literal[
    "input_tokens",
    "output_tokens",
    "total_tokens",
    "characters",
    "seconds",
    "minutes",
    "requests",
    "images",
    "bytes",
]
