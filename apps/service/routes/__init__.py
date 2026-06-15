"""
Routes package for all API endpoints.
Organizes different route modules.
"""

from .cv import router as cv_router

__all__ = ["cv_router"]
