"""The workout list: the basic types, and the activities in app/data to search.

A MET is the kcal burnt per kg of body weight per hour. The values follow the
Compendium of Physical Activities (https://pacompendium.com); single weight
exercises share the value of their group. An id is stored with each workout, so
do not rename or reuse one.
"""
import json
from pathlib import Path
from typing import NamedTuple

from app.services.food_search import split_words

DATA_FILE = Path(__file__).resolve().parents[1] / "data" / "activities.json"
RESULT_LIMIT = 15


class Activity(NamedTuple):
    id: str
    name: str
    met: float
    other_names: str = ""


# Always in the page's list. The page repeats their ids and names.
BASIC = (
    Activity("walking", "Walking", 3.5),
    Activity("running", "Running", 9.8),
    Activity("cycling", "Cycling", 7.5),
    Activity("swimming", "Swimming", 6.0),
    Activity("strength", "Strength training", 5.0),
    Activity("yoga", "Yoga", 2.5),
    Activity("sports", "Sports", 7.0),
    Activity("other", "Other", 4.0),
)
SEARCHABLE = tuple(Activity(*row) for row in json.loads(DATA_FILE.read_text(encoding="utf-8")))
BY_ID = {activity.id: activity for activity in (*BASIC, *SEARCHABLE)}


def search(query: str) -> list[Activity]:
    """Activities matching the most words, best first. A word matches a word's start."""
    wanted = split_words(query)

    def matches(activity: Activity) -> int:
        words = split_words(f"{activity.name} {activity.other_names}")
        return sum(any(word.startswith(part) for word in words) for part in wanted)

    def order(activity: Activity) -> tuple:
        name = split_words(activity.name)
        return (name != wanted, name[: len(wanted)] != wanted, not set(wanted) <= set(name))

    scored = [(matches(activity), activity) for activity in SEARCHABLE]
    most = max((count for count, _ in scored), default=0)
    if most == 0:
        return []
    return sorted((a for count, a in scored if count == most), key=order)[:RESULT_LIMIT]
