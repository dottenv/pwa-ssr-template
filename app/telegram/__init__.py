"""Telegram Mini App support for the Flask app.

Only server-side helpers live here. The bot itself is in the ``bot`` package.
"""

from .initdata import InitDataError, validate_init_data

__all__ = ["InitDataError", "validate_init_data"]
