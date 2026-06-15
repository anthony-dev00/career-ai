import hmac
import os
from fastapi import Header, HTTPException


def verify_internal_secret(x_internal_secret: str = Header(default="")) -> None:
    """Reject requests that don't carry the shared internal secret.

    Uses hmac.compare_digest for constant-time comparison to prevent
    timing side-channel attacks on the shared secret.
    """
    expected = os.getenv("INTERNAL_SECRET", "")
    if not expected:
        raise HTTPException(status_code=500, detail="INTERNAL_SECRET not configured")
    if not hmac.compare_digest(x_internal_secret, expected):
        raise HTTPException(status_code=403, detail="Forbidden")
