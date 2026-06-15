"""Worker entrypoint for service background jobs (Celery)."""

from __future__ import annotations

import argparse
import os

# Init OTel tracing BEFORE Sentry + Celery import so CeleryInstrumentor
# can patch Celery at import time. No-op when OTEL_EXPORTER_OTLP_ENDPOINT
# is unset.
from lib.common.tracing import init_tracing

init_tracing("service-workers")

# Init OTel metrics so per-call LLM histograms (and any future meters) are
# exported from the worker process. No-op when OTEL_EXPORTER_OTLP_ENDPOINT
# is unset.
from lib.common.metrics import init_metrics

init_metrics("service-workers")

# Init Sentry before importing celery_app so CeleryIntegration patches the
# framework. No-op when SENTRY_DSN is unset.
from lib.common.sentry import init_sentry

init_sentry()

from app.celery_app import celery_app


DEFAULT_QUEUE = os.getenv("CELERY_QUEUE", "interaction-scoring")
DEFAULT_LOGLEVEL = os.getenv("CELERY_LOG_LEVEL", "info")
DEFAULT_CONCURRENCY = os.getenv("CELERY_CONCURRENCY", 5)


def _build_worker_argv(
    *,
    queue: str,
    loglevel: str,
    concurrency: str | None,
    without_heartbeat: bool,
) -> list[str]:
    argv = [
        "worker",
        "--queues",
        queue,
        "--loglevel",
        loglevel,
    ]
    if concurrency:
        argv.extend(["--concurrency", concurrency])
    if without_heartbeat:
        argv.append("--without-heartbeat")
    return argv


def start_worker(
    *,
    queue: str,
    loglevel: str,
    concurrency: str | None,
    without_heartbeat: bool,
) -> None:
    argv = _build_worker_argv(
        queue=queue,
        loglevel=loglevel,
        concurrency=concurrency,
        without_heartbeat=without_heartbeat,
    )
    celery_app.worker_main(argv)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Run Thorne service Celery workers."
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    start_parser = subparsers.add_parser("start", help="Start Celery worker")
    start_parser.add_argument("--queue", default=DEFAULT_QUEUE)
    start_parser.add_argument("--loglevel", default=DEFAULT_LOGLEVEL)
    start_parser.add_argument("--concurrency", default=DEFAULT_CONCURRENCY)
    start_parser.add_argument(
        "--without-heartbeat",
        action="store_true",
        help="Disable worker heartbeats (useful for constrained environments).",
    )

    dev_parser = subparsers.add_parser("dev", help="Start worker with debug logs")
    dev_parser.add_argument("--queue", default=DEFAULT_QUEUE)
    dev_parser.add_argument("--concurrency", default=DEFAULT_CONCURRENCY)

    args = parser.parse_args()

    if args.command == "start":
        start_worker(
            queue=args.queue,
            loglevel=args.loglevel,
            concurrency=args.concurrency,
            without_heartbeat=args.without_heartbeat,
        )
        return

    if args.command == "dev":
        start_worker(
            queue=args.queue,
            loglevel="debug",
            concurrency=args.concurrency,
            without_heartbeat=False,
        )


if __name__ == "__main__":
    main()
