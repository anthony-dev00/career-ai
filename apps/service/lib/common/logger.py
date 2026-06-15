from __future__ import annotations

import os
import sys

from loguru import logger


def setup_logging() -> None:
    explicit_env = os.getenv("NODE_ENV") or os.getenv("ENV")
    env = explicit_env or "development"
    level = os.getenv("LOG_LEVEL", "DEBUG" if env != "production" else "INFO").upper()

    logger.remove()

    logger.add(
        sys.stdout,
        level=level,
        colorize=env != "production",
        format=(
            "<green>{time:YYYY-MM-DD HH:mm:ss}</green> | "
            "<level>{level: <8}</level> | "
            "<cyan>{name}</cyan>:<cyan>{line}</cyan> - "
            "<level>{message}</level>"
        )
        if env != "production"
        else "{time} | {level} | {name}:{line} | {message} | {extra}",
        backtrace=True,
        diagnose=env != "production",
    )

    # OTel logs bridge: when an OTLP endpoint is configured, ship a copy of
    # every loguru record through the OTel logs SDK so logs land in the same
    # backend as traces with trace_id/span_id correlation. The collector is
    # responsible for forwarding to whichever downstream sink is configured.
    if os.getenv("OTEL_EXPORTER_OTLP_ENDPOINT"):
        try:
            from opentelemetry._logs import set_logger_provider
            from opentelemetry.sdk._logs import LoggerProvider, LoggingHandler
            from opentelemetry.sdk._logs.export import BatchLogRecordProcessor
            from opentelemetry.exporter.otlp.proto.http._log_exporter import (
                OTLPLogExporter,
            )

            log_provider = LoggerProvider()
            log_provider.add_log_record_processor(
                BatchLogRecordProcessor(OTLPLogExporter())
            )
            set_logger_provider(log_provider)

            otel_handler = LoggingHandler(logger_provider=log_provider)
            # Bridge loguru records through the OTel handler. Loguru sinks
            # accept a callable, so wrap the stdlib handler's emit().
            logger.add(otel_handler, level=level, format="{message}")
        except Exception:
            # Never fail startup over a logging bridge. The stdout sink
            # remains functional regardless.
            pass
