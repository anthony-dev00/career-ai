"""
Shared credit wallet helpers for backend enforcement.
"""

from __future__ import annotations

import uuid
import calendar
import math
from datetime import datetime, timedelta, timezone
from typing import Optional
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import (
    CreditPools,
    CreditTransactions,
    CreditWallets,
    CvAnalysisSessions,
    InterviewSessions,
    OrganizationMembers,
    Organizations,
    SimulationGenerationJobs,
    SimulationSessions,
    SpeechCoachSessions,
)

_FEATURE_LABELS = {
    "cv_analysis": "CV analysis",
    "speech_session": "Speech Coach",
    "ai_interview": "AI Interview",
    "work_simulation": "Work Simulation",
    "cv_builder_suggestion": "CV suggestions",
    "total": "overall practice",
}


def _feature_label(feature_key: str) -> str:
    return _FEATURE_LABELS.get(feature_key, feature_key.replace("_", " "))


class OrgCreditConfig:
    """Small holder for organization credit settings."""

    def __init__(
        self,
        *,
        tokens_monthly: int,
        token_start_date: datetime,
        token_end_date: Optional[datetime],
        billing_model: str = "INDIVIDUAL",
        max_concurrent_sessions: int = 1,
        timezone_name: str = "UTC",
        daily_session_limits: Optional[dict] = None,
    ):
        self.tokens_monthly = tokens_monthly
        self.token_start_date = token_start_date
        self.token_end_date = token_end_date
        self.billing_model = billing_model
        self.max_concurrent_sessions = max_concurrent_sessions
        self.timezone_name = timezone_name
        self.daily_session_limits = daily_session_limits


class InsufficientCreditsError(Exception):
    """Raised when an organization has no available credits."""


class PoolExhaustedError(Exception):
    """Org pool has no remaining credits and overdraft policy is HARD."""


class RateLimitError(Exception):
    """Daily per-module or cross-module rate limit was reached."""

    def __init__(
        self,
        module: str,
        resets_in: int,
        is_total: bool = False,
        *,
        used: Optional[int] = None,
        limit: Optional[int] = None,
    ):
        reset_window = _format_reset_window(resets_in)
        module_label = _feature_label(module)
        message = (
            f"You've covered a lot of ground today across multiple practice areas. Today's overall practice window will open again in about {reset_window}."
            if is_total
            else f"You've made strong progress in {module_label} today. That practice area will open again in about {reset_window}."
        )
        super().__init__(message)
        self.module = module
        self.module_label = module_label
        self.resets_in = resets_in
        self.is_total = is_total
        self.scope = "total" if is_total else "module"
        self.used = used
        self.limit = limit


def _format_reset_window(resets_in: int) -> str:
    total_minutes = max(1, math.ceil(resets_in / 60000))
    if total_minutes < 60:
        suffix = "" if total_minutes == 1 else "s"
        return f"{total_minutes} minute{suffix}"

    total_hours = math.ceil(total_minutes / 60)
    suffix = "" if total_hours == 1 else "s"
    return f"{total_hours} hour{suffix}"


def _format_elapsed_window(started_at: datetime) -> str:
    started_at_utc = (
        started_at.replace(tzinfo=timezone.utc)
        if started_at.tzinfo is None
        else started_at.astimezone(timezone.utc)
    )
    elapsed = max(60, int((datetime.now(timezone.utc) - started_at_utc).total_seconds()))
    total_minutes = max(1, elapsed // 60)
    if total_minutes < 60:
        suffix = "" if total_minutes == 1 else "s"
        return f"{total_minutes} minute{suffix}"

    total_hours = max(1, total_minutes // 60)
    if total_hours < 24:
        suffix = "" if total_hours == 1 else "s"
        return f"{total_hours} hour{suffix}"

    total_days = max(1, total_hours // 24)
    suffix = "" if total_days == 1 else "s"
    return f"{total_days} day{suffix}"


class ConcurrencyLimitError(Exception):
    """The user already has too many active sessions."""

    def __init__(
        self,
        *,
        feature_key: Optional[str] = None,
        session_id: Optional[str] = None,
        started_at: Optional[datetime] = None,
        active_count: Optional[int] = None,
        limit: Optional[int] = None,
    ):
        active_session_label = _feature_label(feature_key) if feature_key else None
        elapsed = _format_elapsed_window(started_at) if started_at else None
        if feature_key and active_session_label and elapsed:
            if active_count and active_count > 1:
                message = (
                    f"You're already making progress across {active_count} sessions. "
                    f"The most recent is {active_session_label}, started about {elapsed} ago. "
                    "Once one wraps up, you'll be ready to begin the next."
                )
            else:
                message = (
                    f"You're already making progress in {active_session_label}, started about {elapsed} ago. "
                    "Wrap that one up, and you'll be ready to begin the next."
                )
        else:
            message = (
                "You're already making progress in another session. Finish or end that one, "
                "and you'll be ready to start the next."
            )

        super().__init__(message)
        self.active_session_type = feature_key
        self.active_session_label = active_session_label
        self.active_session_id = session_id
        self.active_session_started_at = started_at
        self.active_session_count = active_count
        self.limit = limit


def build_rate_limit_error_payload(error: RateLimitError) -> dict:
    return {
        "error": str(error),
        "code": "RATE_LIMITED",
        "resetsIn": error.resets_in,
        "module": error.module,
        "moduleLabel": error.module_label,
        "scope": error.scope,
        "used": error.used,
        "limit": error.limit,
    }


def build_concurrency_limit_error_payload(error: ConcurrencyLimitError) -> dict:
    return {
        "error": str(error),
        "code": "CONCURRENCY_LIMIT",
        "activeSessionType": error.active_session_type,
        "activeSessionLabel": error.active_session_label,
        "activeSessionId": error.active_session_id,
        "activeSessionStartedAt": (
            error.active_session_started_at.isoformat()
            if error.active_session_started_at
            else None
        ),
        "activeSessionCount": error.active_session_count,
        "limit": error.limit,
    }


class ContractExpiredError(Exception):
    """The pooled contract has passed its end date."""

    def __init__(self, expired_date: str):
        super().__init__(
            "Practice access is paused for now because your organization's access window has ended. Your organization administrator can help restore it."
        )
        self.expired_date = expired_date


class MemberSuspendedError(Exception):
    """The member is suspended from starting new sessions."""

    def __init__(self):
        super().__init__(
            "Practice is paused for now. Your instructor can help you get back into sessions."
        )


class CreditService:
    """
    Minimal credit wallet helper that mirrors the Next.js implementation.
    Credits live in user-scoped wallets; allowances come from the user's organization tokens.
    """

    CREDIT_FEATURE_COST = {
        "cv_analysis": 1,
        "speech_session": 2,
        "work_simulation": 4,
        # Billed per minute (1 token / 30 seconds); callers can override exact amount.
        "ai_interview": 2,
        "cv_builder_suggestion": 0,
        "cv_builder_script_generation": 0,
    }

    _MEMBER_ACTIVE_STATUSES = {"ACTIVE", "INVITED"}
    _DEFAULT_DAILY_SESSION_LIMITS = {
        "cv_analysis": 8,
        "speech_session": 15,
        "ai_interview": 8,
        "work_simulation": 8,
        "cv_builder_suggestion": 50,
        "total": 30,
    }
    _SESSION_RATE_LIMIT_FEATURES = {
        "cv_analysis",
        "speech_session",
        "ai_interview",
        "work_simulation",
    }
    _TRANSACTION_RATE_LIMIT_FEATURES = {"cv_builder_suggestion"}
    _ACTIVE_CV_STATUSES = {"processing"}
    _ACTIVE_INTERVIEW_STATUSES = {"active"}
    def _utcnow(self) -> datetime:
        return datetime.now(timezone.utc)

    def _clamp_day(self, year: int, month: int, day: int) -> int:
        _, days_in_month = calendar.monthrange(year, month)
        return min(day, days_in_month)

    def _next_reset_from_anchor(self, anchor: datetime, base: Optional[datetime] = None) -> datetime:
        """
        Compute the next reset date anchored to the organization's start date.
        """
        now = base or self._utcnow()
        anchor_day = anchor.day
        current_month_day = self._clamp_day(now.year, now.month, anchor_day)
        current_month_reset = datetime(now.year, now.month, current_month_day, tzinfo=timezone.utc)
        if now < current_month_reset:
            return current_month_reset

        next_year = now.year + (1 if now.month == 12 else 0)
        next_month = 1 if now.month == 12 else now.month + 1
        next_month_day = self._clamp_day(next_year, next_month, anchor_day)
        return datetime(next_year, next_month, next_month_day, tzinfo=timezone.utc)

    async def _get_org_config(
        self, db: AsyncSession, organization_id: str
    ) -> OrgCreditConfig:
        stmt = select(
            Organizations.tokens_monthly,
            Organizations.token_start_date,
            Organizations.token_end_date,
            Organizations.billing_model,
            Organizations.max_concurrent_sessions,
            Organizations.timezone,
            Organizations.daily_session_limits,
        ).where(Organizations.id == organization_id)
        result = await db.execute(stmt)
        row = result.one_or_none()
        if not row:
            raise ValueError("ORGANIZATION_NOT_FOUND")

        (
            tokens_monthly,
            token_start_date,
            token_end_date,
            billing_model,
            max_concurrent_sessions,
            timezone_name,
            daily_session_limits,
        ) = row
        return OrgCreditConfig(
            tokens_monthly=tokens_monthly or 0,
            token_start_date=token_start_date,
            token_end_date=token_end_date,
            billing_model=billing_model,
            max_concurrent_sessions=max_concurrent_sessions or 0,
            timezone_name=timezone_name or "UTC",
            daily_session_limits=daily_session_limits,
        )

    def _resolve_timezone(self, timezone_name: Optional[str]) -> ZoneInfo:
        try:
            return ZoneInfo(timezone_name or "UTC")
        except ZoneInfoNotFoundError:
            return ZoneInfo("UTC")

    def _to_utc(self, value: datetime) -> datetime:
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)

    def _start_of_today_in_timezone(self, timezone_name: str) -> datetime:
        tz = self._resolve_timezone(timezone_name)
        now_local = self._utcnow().astimezone(tz)
        start_local = now_local.replace(hour=0, minute=0, second=0, microsecond=0)
        return start_local.astimezone(timezone.utc)

    def _end_of_day_in_timezone(self, value: datetime, timezone_name: str) -> datetime:
        tz = self._resolve_timezone(timezone_name)
        local_value = self._to_utc(value).astimezone(tz)
        end_local = local_value.replace(hour=23, minute=59, second=59, microsecond=999000)
        return end_local.astimezone(timezone.utc)

    def _ms_until_midnight(self, timezone_name: str) -> int:
        tz = self._resolve_timezone(timezone_name)
        now_utc = self._utcnow()
        now_local = now_utc.astimezone(tz)
        tomorrow_local = (now_local + timedelta(days=1)).replace(
            hour=0, minute=0, second=0, microsecond=0
        )
        delta = tomorrow_local.astimezone(timezone.utc) - now_utc
        return max(0, int(delta.total_seconds() * 1000))

    def _normalize_limits(self, raw_limits: Optional[dict]) -> dict[str, int]:
        if not isinstance(raw_limits, dict):
            return {}
        normalized: dict[str, int] = {}
        for key, value in raw_limits.items():
            if isinstance(value, bool):
                continue
            try:
                normalized[str(key)] = int(value)
            except (TypeError, ValueError):
                continue
        return normalized

    def _is_rate_limited_feature(self, feature: str) -> bool:
        return (
            feature in self._SESSION_RATE_LIMIT_FEATURES
            or feature in self._TRANSACTION_RATE_LIMIT_FEATURES
        )

    def _check_contract_expiry(self, org_config: OrgCreditConfig) -> None:
        if org_config.billing_model != "POOLED" or not org_config.token_end_date:
            return

        expiry = self._end_of_day_in_timezone(
            org_config.token_end_date, org_config.timezone_name
        )
        if self._utcnow() > expiry:
            raise ContractExpiredError(org_config.token_end_date.strftime("%Y-%m-%d"))

    def _check_member_suspended(self, member: OrganizationMembers) -> None:
        if member.suspended:
            raise MemberSuspendedError()

    async def _check_concurrency_limit(
        self,
        db: AsyncSession,
        *,
        user_id: str,
        org_config: OrgCreditConfig,
        member: OrganizationMembers,
    ) -> None:
        limit = (
            member.max_concurrent_sessions_override
            if member.max_concurrent_sessions_override is not None
            else org_config.max_concurrent_sessions
        )
        cutoff = self._utcnow() - timedelta(hours=24)
        if limit <= 0:
            return

        cv_count = await self._count_rows(
            db,
            CvAnalysisSessions,
            CvAnalysisSessions.user_id == user_id,
            CvAnalysisSessions.status.in_(self._ACTIVE_CV_STATUSES),
            CvAnalysisSessions.created_at >= cutoff,
        )
        speech_count = await self._count_rows(
            db,
            SpeechCoachSessions,
            SpeechCoachSessions.user_id == user_id,
            SpeechCoachSessions.started.is_(True),
            SpeechCoachSessions.ended_at.is_(None),
            SpeechCoachSessions.created_at >= cutoff,
        )
        interview_count = await self._count_rows(
            db,
            InterviewSessions,
            InterviewSessions.user_id == user_id,
            InterviewSessions.status.in_(self._ACTIVE_INTERVIEW_STATUSES),
            InterviewSessions.created_at >= cutoff,
        )
        simulation_count = await self._count_rows(
            db,
            SimulationSessions,
            SimulationSessions.user_id == user_id,
            SimulationSessions.simulation_generation_jobs.any(
                SimulationGenerationJobs.status == "running"
            ),
            SimulationSessions.created_at >= cutoff,
        )
        total = (
            cv_count
            + speech_count
            + interview_count
            + simulation_count
        )
        if total >= limit:
            latest_active = await self._find_latest_active_session(
                db,
                user_id=user_id,
                cutoff=cutoff,
            )
            if latest_active:
                raise ConcurrencyLimitError(
                    feature_key=latest_active["feature_key"],
                    session_id=latest_active["session_id"],
                    started_at=latest_active["started_at"],
                    active_count=total,
                    limit=limit,
                )
            raise ConcurrencyLimitError(active_count=total, limit=limit)

    async def _count_rows(self, db: AsyncSession, model, *filters) -> int:
        return await db.scalar(select(func.count()).select_from(model).where(*filters)) or 0

    async def _find_latest_active_session(
        self,
        db: AsyncSession,
        *,
        user_id: str,
        cutoff: datetime,
    ) -> Optional[dict[str, datetime | str]]:
        queries = [
            (
                "cv_analysis",
                select(CvAnalysisSessions.id, CvAnalysisSessions.created_at)
                .where(
                    CvAnalysisSessions.user_id == user_id,
                    CvAnalysisSessions.status.in_(self._ACTIVE_CV_STATUSES),
                    CvAnalysisSessions.created_at >= cutoff,
                )
                .order_by(CvAnalysisSessions.created_at.desc())
                .limit(1),
            ),
            (
                "speech_session",
                select(SpeechCoachSessions.id, SpeechCoachSessions.created_at)
                .where(
                    SpeechCoachSessions.user_id == user_id,
                    SpeechCoachSessions.started.is_(True),
                    SpeechCoachSessions.ended_at.is_(None),
                    SpeechCoachSessions.created_at >= cutoff,
                )
                .order_by(SpeechCoachSessions.created_at.desc())
                .limit(1),
            ),
            (
                "ai_interview",
                select(InterviewSessions.id, InterviewSessions.created_at)
                .where(
                    InterviewSessions.user_id == user_id,
                    InterviewSessions.status.in_(self._ACTIVE_INTERVIEW_STATUSES),
                    InterviewSessions.created_at >= cutoff,
                )
                .order_by(InterviewSessions.created_at.desc())
                .limit(1),
            ),
            (
                "work_simulation",
                select(SimulationSessions.id, SimulationSessions.created_at)
                .join(
                    SimulationGenerationJobs,
                    SimulationGenerationJobs.session_id == SimulationSessions.id,
                )
                .where(
                    SimulationSessions.user_id == user_id,
                    SimulationSessions.created_at >= cutoff,
                    SimulationGenerationJobs.status == "running",
                )
                .order_by(SimulationSessions.created_at.desc())
                .limit(1),
            ),
        ]

        latest_active: Optional[dict[str, datetime | str]] = None
        latest_timestamp: Optional[datetime] = None

        for feature_key, stmt in queries:
            row = (await db.execute(stmt)).first()
            if not row:
                continue

            session_id, started_at = row
            started_at_utc = self._to_utc(started_at)
            if latest_timestamp is None or started_at_utc > latest_timestamp:
                latest_timestamp = started_at_utc
                latest_active = {
                    "feature_key": feature_key,
                    "session_id": session_id,
                    "started_at": started_at,
                }

        return latest_active

    async def _count_sessions_since(
        self, db: AsyncSession, *, model, user_id: str, start_at: datetime
    ) -> int:
        return await self._count_rows(
            db,
            model,
            model.user_id == user_id,
            model.created_at >= start_at,
        )

    async def _check_daily_rate_limit(
        self,
        db: AsyncSession,
        *,
        user_id: str,
        member: OrganizationMembers,
        org_config: OrgCreditConfig,
        feature_key: str,
    ) -> None:
        member_limits = self._normalize_limits(member.daily_session_limits_override)
        org_limits = self._normalize_limits(org_config.daily_session_limits)

        effective_limit = (
            member_limits[feature_key] if feature_key in member_limits
            else org_limits[feature_key] if feature_key in org_limits
            else self._DEFAULT_DAILY_SESSION_LIMITS.get(feature_key)
        )
        if not effective_limit or effective_limit <= 0:
            return

        today_start = self._start_of_today_in_timezone(org_config.timezone_name)

        if feature_key == "cv_analysis":
            module_count = await self._count_sessions_since(
                db, model=CvAnalysisSessions, user_id=user_id, start_at=today_start
            )
        elif feature_key == "speech_session":
            module_count = await self._count_sessions_since(
                db, model=SpeechCoachSessions, user_id=user_id, start_at=today_start
            )
        elif feature_key == "ai_interview":
            module_count = await self._count_sessions_since(
                db, model=InterviewSessions, user_id=user_id, start_at=today_start
            )
        elif feature_key == "work_simulation":
            module_count = await self._count_sessions_since(
                db, model=SimulationSessions, user_id=user_id, start_at=today_start
            )
        elif feature_key in self._TRANSACTION_RATE_LIMIT_FEATURES:
            module_count = await self._count_rows(
                db,
                CreditTransactions,
                CreditTransactions.member_id == member.id,
                CreditTransactions.feature == feature_key,
                CreditTransactions.transaction_type == "DEBIT",
                CreditTransactions.created_at >= today_start,
            )
        else:
            return

        if module_count >= effective_limit:
            raise RateLimitError(
                feature_key,
                self._ms_until_midnight(org_config.timezone_name),
                False,
                used=module_count,
                limit=effective_limit,
            )

        total_limit = (
            member_limits["total"] if "total" in member_limits
            else org_limits["total"] if "total" in org_limits
            else self._DEFAULT_DAILY_SESSION_LIMITS["total"]
        )
        if not total_limit or total_limit <= 0:
            return

        cv_total = await self._count_sessions_since(
            db, model=CvAnalysisSessions, user_id=user_id, start_at=today_start
        )
        speech_total = await self._count_sessions_since(
            db, model=SpeechCoachSessions, user_id=user_id, start_at=today_start
        )
        interview_total = await self._count_sessions_since(
            db, model=InterviewSessions, user_id=user_id, start_at=today_start
        )
        simulation_total = await self._count_sessions_since(
            db, model=SimulationSessions, user_id=user_id, start_at=today_start
        )
        cv_suggestion_total = await self._count_rows(
            db,
            CreditTransactions,
            CreditTransactions.member_id == member.id,
            CreditTransactions.feature == "cv_builder_suggestion",
            CreditTransactions.transaction_type == "DEBIT",
            CreditTransactions.created_at >= today_start,
        )

        all_total = (
            cv_total
            + speech_total
            + interview_total
            + simulation_total
            + cv_suggestion_total
        )
        if all_total >= total_limit:
            raise RateLimitError(
                "total",
                self._ms_until_midnight(org_config.timezone_name),
                True,
                used=all_total,
                limit=total_limit,
            )

    async def _run_session_gates(
        self,
        db: AsyncSession,
        *,
        user_id: str,
        member: OrganizationMembers,
        org_config: OrgCreditConfig,
        feature_key: str,
    ) -> None:
        self._check_contract_expiry(org_config)
        self._check_member_suspended(member)
        await self._check_concurrency_limit(
            db,
            user_id=user_id,
            org_config=org_config,
            member=member,
        )
        await self._check_daily_rate_limit(
            db,
            user_id=user_id,
            member=member,
            org_config=org_config,
            feature_key=feature_key,
        )

    async def _load_wallet(
        self,
        db: AsyncSession,
        *,
        user_id: str,
        org_config: OrgCreditConfig,
        with_lock: bool = True,
    ) -> CreditWallets:

        monthly_credits = org_config.tokens_monthly
        now = self._utcnow()
        next_reset_at = self._next_reset_from_anchor(org_config.token_start_date, now)
        stmt = select(CreditWallets).where(CreditWallets.scope_id == user_id)
        if with_lock:
            stmt = stmt.with_for_update()
        result = await db.execute(stmt)
        wallet = result.scalar_one_or_none()

        if wallet:
            updated = False
            if wallet.credits_monthly != monthly_credits:
                wallet.credits_monthly = monthly_credits
                updated = True
            if wallet.next_reset_at != next_reset_at:
                wallet.next_reset_at = next_reset_at
                updated = True
            if updated:
                wallet.updated_at = now
            return wallet

        wallet = CreditWallets(
            id=str(uuid.uuid4()),
            scope_id=user_id,
            credits_monthly=monthly_credits,
            credits_used=0,
            bonus_credits=0,
            top_up_balance_cents=0,
            last_reset_at=org_config.token_start_date,
            next_reset_at=next_reset_at,
            created_at=now,
            updated_at=now,
        )
        db.add(wallet)
        await db.flush()
        return wallet

    async def _refresh_wallet_if_needed(
        self, db: AsyncSession, wallet: CreditWallets, org_config: OrgCreditConfig
    ) -> CreditWallets:
        now = self._utcnow()
        if org_config.token_end_date and now > org_config.token_end_date:
            wallet.credits_monthly = 0
            wallet.credits_used = 0
            wallet.last_reset_at = org_config.token_end_date
            wallet.next_reset_at = org_config.token_end_date
            wallet.updated_at = now
            await db.flush()
            return wallet

        if wallet.next_reset_at and wallet.next_reset_at > now:
            return wallet

        wallet.credits_used = 0
        wallet.credits_monthly = org_config.tokens_monthly
        wallet.last_reset_at = now
        wallet.next_reset_at = self._next_reset_from_anchor(org_config.token_start_date, now)
        wallet.updated_at = now
        await db.flush()
        return wallet

    def _remaining(self, wallet: CreditWallets) -> int:
        return wallet.credits_monthly + wallet.bonus_credits - wallet.credits_used

    # ------------------------------------------------------------------
    # Pool helpers
    # ------------------------------------------------------------------

    def _calculate_pool_remaining(self, pool: CreditPools) -> int:
        return pool.credits_total + pool.bonus_credits - pool.credits_used

    async def _assert_wallet_can_consume(
        self,
        db: AsyncSession,
        wallet: CreditWallets,
        *,
        allow_when_overdrawn: bool = False,
    ) -> int:
        remaining = self._remaining(wallet)
        if not allow_when_overdrawn and remaining < 0:
            if db.in_transaction():
                await db.rollback()
            raise InsufficientCreditsError()
        return remaining

    async def consume_pooled_credits(
        self,
        db: AsyncSession,
        *,
        user_id: str,
        organization_id: str,
        feature: str,
        description: Optional[str] = None,
        metadata: Optional[dict] = None,
        amount_override: Optional[int] = None,
        gate_check: bool = True,
        _org_config: Optional[OrgCreditConfig] = None,
    ) -> dict:
        """
        Pool-based credit consumption. Mirrors consumePooledCredits from pool-credits.ts.

        Returns a dict with ``transaction_id`` (str | None) and ``remaining`` (int).
        Raises PoolExhaustedError on gate failures.
        """
        normalized_override = None
        if amount_override is not None:
            try:
                normalized_override = max(int(amount_override), 0)
            except (TypeError, ValueError):
                raise ValueError("Invalid override amount")

        cost = (
            normalized_override
            if normalized_override is not None
            else self.CREDIT_FEATURE_COST.get(feature)
        )
        if cost is None:
            raise ValueError("Unsupported feature")

        now = self._utcnow()

        # 1. Load pool (locked), member (locked), and org config in three queries.
        # Both rows are locked upfront so the cap check and debit are race-free.
        pool_stmt = (
            select(CreditPools)
            .where(CreditPools.organization_id == organization_id)
            .with_for_update()
        )
        pool_result = await db.execute(pool_stmt)
        pool = pool_result.scalar_one_or_none()
        if not pool:
            raise ValueError("CREDIT_POOL_NOT_FOUND")

        member_stmt = (
            select(OrganizationMembers)
            .where(
                OrganizationMembers.organization_id == organization_id,
                OrganizationMembers.user_id == user_id,
                OrganizationMembers.status.in_(self._MEMBER_ACTIVE_STATUSES),
            )
            .with_for_update()
        )
        member_result = await db.execute(member_stmt)
        member = member_result.scalar_one_or_none()
        if not member:
            raise ValueError("ORGANIZATION_MEMBER_NOT_FOUND")

        # Use the pre-fetched org config when available (passed from consume_feature to
        # avoid a second round-trip to the organizations table).  Fall back to a fresh
        # query when consume_pooled_credits is called directly.
        if _org_config is not None:
            org_config = _org_config
        else:
            org_stmt = select(
                Organizations.tokens_monthly,
                Organizations.token_start_date,
                Organizations.token_end_date,
            ).where(Organizations.id == organization_id)
            org_result = await db.execute(org_stmt)
            org_row = org_result.one_or_none()
            if not org_row:
                raise ValueError("ORGANIZATION_NOT_FOUND")
            tokens_monthly, token_start_date, token_end_date = org_row
            org_config = OrgCreditConfig(
                tokens_monthly=tokens_monthly or 0,
                token_start_date=token_start_date,
                token_end_date=token_end_date,
            )

        # 2. Expiry gate — always checked regardless of gate_check flag
        if org_config.token_end_date and now > org_config.token_end_date:
            raise PoolExhaustedError()

        # 3. Gate checks
        if gate_check:
            if pool.overdraft_policy == "HARD":
                remaining = self._calculate_pool_remaining(pool)
                if remaining < cost:
                    raise PoolExhaustedError()

        if cost == 0:
            return {"transaction_id": None, "remaining": self._calculate_pool_remaining(pool)}

        # 4. Debit
        tx_id = str(uuid.uuid4())

        if pool.overdraft_policy == "SOFT" or not gate_check:
            # Direct increments — no conditional guard needed
            # When gate_check=False (session completion), always debit even under HARD policy.
            # Completed sessions must record their consumption.
            pool.credits_used += cost  # increment first; snapshot below reflects post-debit state
            pool.updated_at = now

            snapshot = self._calculate_pool_remaining(pool)

            transaction = CreditTransactions(
                id=tx_id,
                transaction_type="DEBIT",
                feature=feature,
                amount=cost,
                description=description,
                metadata_=metadata,
                organization_id=organization_id,
                member_id=member.id,
                pool_snapshot=snapshot,
                created_at=now,
            )
            db.add(transaction)
            await db.flush()

            return {"transaction_id": tx_id, "remaining": snapshot}

        # HARD policy: conditional UPDATE via raw SQL
        raw_result = await db.execute(
            text(
                "UPDATE credit_pools "
                "SET credits_used = credits_used + :cost, updated_at = now() "
                "WHERE id = :pool_id "
                "  AND credits_used + :cost <= credits_total + bonus_credits "
                "RETURNING id"
            ),
            {"cost": cost, "pool_id": pool.id},
        )
        updated_row = raw_result.fetchone()
        if updated_row is None:
            raise PoolExhaustedError()

        # Expire the ORM object so next access re-reads from DB
        await db.refresh(pool)

        snapshot = self._calculate_pool_remaining(pool)

        transaction = CreditTransactions(
            id=tx_id,
            transaction_type="DEBIT",
            feature=feature,
            amount=cost,
            description=description,
            metadata_=metadata,
            organization_id=organization_id,
            member_id=member.id,
            pool_snapshot=snapshot,
            created_at=now,
        )
        db.add(transaction)
        await db.flush()

        return {"transaction_id": tx_id, "remaining": snapshot}

    async def consume_feature(
        self,
        db: AsyncSession,
        *,
        organization_id: str,
        user_id: str,
        feature: str,
        description: Optional[str] = None,
        metadata: Optional[dict] = None,
        amount_override: Optional[int] = None,
        allow_when_overdrawn: bool = False,
    ) -> Optional[str]:
        normalized_override = None
        if amount_override is not None:
            try:
                normalized_override = max(int(amount_override), 0)
            except (TypeError, ValueError):
                raise ValueError("Invalid override amount")

        cost = (
            normalized_override
            if normalized_override is not None
            else self.CREDIT_FEATURE_COST.get(feature)
        )
        if cost is None:
            raise ValueError("Unsupported feature")

        # FastAPI dependency caching can leave a read-only transaction open on the
        # shared session (e.g. the auth dependency runs a SELECT). Ensure we start
        # with a clean session before beginning our own transaction to avoid
        # "transaction already begun" errors.
        if db.in_transaction():
            await db.rollback()

        org_config = await self._get_org_config(db, organization_id)

        if org_config.billing_model == "POOLED":
            result = await self.consume_pooled_credits(
                db,
                user_id=user_id,
                organization_id=organization_id,
                feature=feature,
                description=description,
                metadata=metadata,
                amount_override=amount_override,
                gate_check=not allow_when_overdrawn,
                _org_config=org_config,
            )
            await db.commit()
            return result.get("transaction_id")

        wallet = await self._load_wallet(
            db,
            user_id=user_id,
            org_config=org_config,
            with_lock=False,
        )
        wallet = await self._refresh_wallet_if_needed(db, wallet, org_config)
        await self._assert_wallet_can_consume(
            db,
            wallet,
            allow_when_overdrawn=allow_when_overdrawn,
        )

        if cost == 0:
            await db.commit()
            return None

        # Core billing rule: allow wallets to go negative instead of aborting
        # the run when the remaining balance is below the debit amount.
        wallet.credits_used += cost
        wallet.updated_at = self._utcnow()

        tx_id = str(uuid.uuid4())
        transaction = CreditTransactions(
            id=tx_id,
            wallet_id=wallet.id,
            transaction_type="DEBIT",
            feature=feature,
            amount=cost,
            description=description,
            metadata_=metadata,
            created_at=self._utcnow(),
        )
        db.add(transaction)
        await db.commit()
        return tx_id

    async def consume_feature_for_member(
        self,
        db: AsyncSession,
        *,
        organization_id: str,
        user_id: str,
        feature: str,
        description: Optional[str] = None,
        metadata: Optional[dict] = None,
        amount_override: Optional[int] = None,
        allow_when_overdrawn: bool = False,
    ) -> Optional[str]:
        if db.in_transaction():
            await db.rollback()

        membership_stmt = select(OrganizationMembers).where(
            OrganizationMembers.organization_id == organization_id,
            OrganizationMembers.user_id == user_id,
            OrganizationMembers.status.in_(self._MEMBER_ACTIVE_STATUSES),
        )
        membership_result = await db.execute(membership_stmt)
        membership = membership_result.scalar_one_or_none()
        if not membership:
            raise ValueError("User is not a member of the organization")

        if not allow_when_overdrawn and self._is_rate_limited_feature(feature):
            org_config = await self._get_org_config(db, organization_id)
            await self._run_session_gates(
                db,
                user_id=user_id,
                member=membership,
                org_config=org_config,
                feature_key=feature,
            )

        return await self.consume_feature(
            db,
            organization_id=organization_id,
            user_id=user_id,
            feature=feature,
            description=description,
            metadata=metadata,
            amount_override=amount_override,
            allow_when_overdrawn=allow_when_overdrawn,
        )

    async def refund_transaction(self, db: AsyncSession, transaction_id: str) -> None:
        if db.in_transaction():
            await db.rollback()

        async with db.begin():
            stmt = (
                select(CreditTransactions)
                .options(selectinload(CreditTransactions.wallet))
                .where(CreditTransactions.id == transaction_id)
            )
            result = await db.execute(stmt)
            transaction = result.scalar_one_or_none()
            if not transaction or transaction.transaction_type != "DEBIT":
                return

            if transaction.wallet_id is None:
                raise ValueError(
                    "Use refund_pooled_transaction for pool-based transactions"
                )

            wallet = transaction.wallet
            if not wallet:
                return

            wallet.credits_used = max(wallet.credits_used - transaction.amount, 0)
            wallet.updated_at = self._utcnow()

            refund = CreditTransactions(
                id=str(uuid.uuid4()),
                wallet_id=wallet.id,
                transaction_type="REFUND",
                feature=transaction.feature,
                amount=transaction.amount,
                description="Automatic refund",
                metadata_={"refund_for": transaction_id},
                created_at=self._utcnow(),
            )
            db.add(refund)


credit_service = CreditService()
