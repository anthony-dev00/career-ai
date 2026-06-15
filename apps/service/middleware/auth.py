"""
Authentication middleware for first-party JWT tokens.

This module now delegates to jwks_auth.py for RS256 JWKS-based validation.
Kept as the import target so existing route files don't need changes.
"""

# Re-export everything from the new JWKS auth module
from middleware.jwks_auth import (  # noqa: F401
    CurrentOrganizationContext,
    _verify_token,
    _verify_token_with_expiry,
    get_current_user,
    get_current_user_from_token,
    get_current_user_from_ticket,
    get_current_org_user,
    get_current_org_user_from_token,
    get_current_org_user_from_ticket,
)
