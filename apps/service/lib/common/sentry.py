"""Sentry init shared by FastAPI app + Celery worker.

Errors only — `traces_sample_rate=0` keeps perf monitoring off until we opt in.
No-op when SENTRY_DSN is unset.

Trace correlation note (vs Node):
    The Node side wires SentrySpanProcessor / SentryPropagator /
    SentrySampler into the OTel SDK so Sentry events share `trace_id`
    with OTel logs and traces (see packages/logger/src/createTracer.ts).
    The Python sentry-sdk does not currently ship an equivalent OTel
    bridge that we use, so Sentry events emitted from apps/service
    carry their own internal trace_id distinct from the OTel pipeline's
    trace_id. Cross-pipeline correlation between Python Sentry events
    and Better Stack traces is therefore by request URL / timestamp /
    user_id only — not by trace_id.

    To regain trace_id correlation, switch to `sentry_sdk.opentelemetry`
    span processor + propagator (sentry-sdk >= 2.0). Out of scope until
    we hit a debugging case where the lack of correlation actually
    blocks an incident — current call volume is low enough that
    timestamp+user_id pivots are sufficient.
"""

from __future__ import annotations

import os


def init_sentry() -> None:
    dsn = os.getenv("SENTRY_DSN")
    if not dsn:
        return

    import sentry_sdk
    from sentry_sdk.integrations.fastapi import FastApiIntegration
    from sentry_sdk.integrations.celery import CeleryIntegration

    sentry_sdk.init(
        dsn=dsn,
        environment=(
            os.getenv("SENTRY_ENVIRONMENT")
            or os.getenv("NODE_ENV")
            or os.getenv("ENVIRONMENT")
            or "development"
        ),
        # Off — request headers (Authorization bearer, JWT cookies) would
        # otherwise land in breadcrumbs / event payloads. Attach identity
        # explicitly via sentry_sdk.set_user() inside auth-aware code paths.
        send_default_pii=False,
        traces_sample_rate=0,
        integrations=[FastApiIntegration(), CeleryIntegration()],
    )
