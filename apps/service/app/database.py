"""
Database configuration and session management for ThorneAI Backend
Fully async implementation using asyncpg
"""

import os
from typing import AsyncGenerator

from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    create_async_engine,
    AsyncSession,
    async_sessionmaker,
)
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# Fetch connection string once; fall back to legacy pieces if needed for local dev
DATABASE_URL = (
    os.getenv("SERVICE_DATABASE_URL")
    or os.getenv("DATABASE_URL")
    or os.getenv("DB_URL")
)

if not DATABASE_URL:
    raise ValueError("SERVICE_DATABASE_URL (or DATABASE_URL / DB_URL) must be set.")

# Ensure the provided DSN uses an async driver (FastAPI dev server may pass sync url)
if DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+asyncpg://", 1)
    
elif DATABASE_URL.startswith("postgres://"):
    # Heroku-style URLs omit the "ql" part; SQLAlchemy can't load the "postgres" dialect
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+asyncpg://", 1)


# Configure SSL only when cert PEM is provided (localhost dev can run without SSL).
connect_args: dict[str, object] = {"statement_cache_size": 0}


def _read_int_env(name: str, fallback: int, minimum: int = 0) -> int:
    raw = os.getenv(name)
    if raw is None or raw.strip() == "":
        return fallback

    try:
        value = int(raw)
    except ValueError as exc:
        raise ValueError(f"{name} must be an integer. Received '{raw}'.") from exc

    if value < minimum:
        raise ValueError(
            f"{name} must be greater than or equal to {minimum}. Received {value}."
        )

    return value


SERVICE_DB_POOL_SIZE = _read_int_env("SERVICE_DB_POOL_SIZE", fallback=3, minimum=1)
SERVICE_DB_MAX_OVERFLOW = _read_int_env("SERVICE_DB_MAX_OVERFLOW", fallback=1, minimum=0)
SERVICE_DB_POOL_TIMEOUT_SECONDS = _read_int_env(
    "SERVICE_DB_POOL_TIMEOUT_SECONDS", fallback=15, minimum=1
)
SERVICE_DB_POOL_RECYCLE_SECONDS = _read_int_env(
    "SERVICE_DB_POOL_RECYCLE_SECONDS", fallback=300, minimum=1
)

# Create async SQLAlchemy engine
async_engine = create_async_engine(
    DATABASE_URL,
    pool_pre_ping=True,
    pool_recycle=SERVICE_DB_POOL_RECYCLE_SECONDS,
    pool_size=SERVICE_DB_POOL_SIZE,
    max_overflow=SERVICE_DB_MAX_OVERFLOW,
    pool_timeout=SERVICE_DB_POOL_TIMEOUT_SECONDS,
    echo=False,  # Set to True for debugging
    connect_args=connect_args,
)

# Create async session factory
AsyncSessionLocal = async_sessionmaker(
    bind=async_engine,
    class_=AsyncSession,
    autocommit=False,
    autoflush=False,
    expire_on_commit=False,
)


# Async dependency
async def get_async_db() -> AsyncGenerator[AsyncSession, None]:
    """
    Dependency to get async database session
    """
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()


async def init_db() -> None:
    """
    Validate database connectivity on startup without mutating schema.
    """
    async with async_engine.begin() as conn:
        await conn.execute(text("SELECT 1"))


async def close_db() -> None:
    """
    Close database connections
    """
    await async_engine.dispose()
