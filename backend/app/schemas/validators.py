"""Checks shared by the request schemas. Each raises the message the page shows."""
import datetime as dt
import re
from typing import Annotated

from pydantic import BeforeValidator

# The page repeats these limits in frontend/src/utils/validation.js.
FIRST_DAY = dt.date(2000, 1, 1)
DATE_MESSAGE = "Choose a date from 1 January 2000 to today"


def number(value: object, message: str) -> float:
    if isinstance(value, bool):
        raise ValueError(message)
    try:
        return float(value)
    except (TypeError, ValueError, OverflowError):
        raise ValueError(message) from None


def one_of(value: object, allowed: tuple, message: str) -> object:
    if value not in allowed:
        raise ValueError(message)
    return value


def _day(value: object) -> dt.date:
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ValueError(DATE_MESSAGE)
    try:
        day = dt.date.fromisoformat(value)
    except ValueError:
        raise ValueError(DATE_MESSAGE) from None
    # The user's time zone is unknown and may be a day ahead of UTC.
    latest = dt.datetime.now(dt.UTC).date() + dt.timedelta(days=1)
    if not FIRST_DAY <= day <= latest:
        raise ValueError(DATE_MESSAGE)
    return day


# A calendar date of the user, sent as YYYY-MM-DD.
Day = Annotated[dt.date, BeforeValidator(_day)]
