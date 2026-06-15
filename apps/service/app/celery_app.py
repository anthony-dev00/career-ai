"""Celery app configuration for service-owned background jobs."""

from __future__ import annotations

import os

from celery import Celery

BROKER_URL = os.getenv("CELERY_BROKER_URL") or os.getenv("REDIS_URL", "redis://localhost:6379/0")
RESULT_BACKEND = os.getenv("CELERY_RESULT_BACKEND") or os.getenv("REDIS_URL", "redis://localhost:6379/0")

celery_app = Celery(
    "thorne_service",
    broker=BROKER_URL,
    backend=RESULT_BACKEND,
    include=["lib.voice.work_simulations.interaction_scene.jobs.scoring_tasks"],
)

celery_app.conf.update(
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    timezone=os.getenv("TZ", "UTC"),
    enable_utc=True,
    task_acks_late=True,
    worker_prefetch_multiplier=1,
    task_default_queue="interaction-scoring",
    task_routes={
        "lib.voice.work_simulations.interaction_scene.jobs.scoring_tasks.*": {
            "queue": "interaction-scoring"
        }
    },
    broker_connection_retry_on_startup=True,
)

# Explicit include is preferred here; this call is harmless and keeps defaults in place.
celery_app.autodiscover_tasks(["lib.voice.work_simulations.interaction_scene.jobs"])
