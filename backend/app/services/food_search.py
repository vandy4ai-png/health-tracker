"""Food and calorie search over two lists in app/data.

foods.json is a copy of USDA FoodData Central, written by
scripts/import_foods.py. indian_foods.json is kept by hand, with estimated
calories. Nothing is sent anywhere when a user searches.
"""
import json
import re
from functools import lru_cache
from pathlib import Path
from typing import NamedTuple

DATA_DIR = Path(__file__).resolve().parents[1] / "data"
RESULT_LIMIT = 15
# Words that mark a plain form of a food.
PLAIN_WORDS = {"raw", "boiled", "cooked", "plain"}
# Other spellings, each read as the first one, in searches and in names.
SPELLINGS = {
    other: usual
    for usual, *others in (
        line.split()
        for line in (
            "chapati chapatti chappati chappatti chapathi",
            "paratha parantha parotha prantha",
            "puri poori",
            "dal daal dhal dahl",
            "paneer panir",
            "idli idly",
            "dosa dosai dhosa",
            "sambar sambhar",
            "biryani biriyani briyani",
            "pulao pulav pilau",
            "khichdi khichri kichdi kichadi",
            "chole chhole choley",
            "chana channa",
            "rajma rajmah",
            "sabzi sabji subzi",
            "aloo alu",
            "gobi gobhi",
            "upma upama uppuma",
            "pakora pakoda",
            "vada wada",
            "ladoo laddu laddoo",
            "halwa halva",
            "lassi lassee",
            "chaas chhaas chach",
        )
    )
    for other in others
}


class FoodSearchError(Exception):
    pass


def split_words(text: str) -> list[str]:
    # A final "s" is dropped, so that "eggs" and "egg" match.
    words = (
        word[:-1] if len(word) > 3 and word.endswith("s") else word
        for word in re.findall(r"\w+", text.casefold())
    )
    return [SPELLINGS.get(word, word) for word in words]


def _read(file_name: str) -> list:
    try:
        return json.loads((DATA_DIR / file_name).read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        raise FoodSearchError("Food search is not available") from error


class _Food(NamedTuple):
    result: dict  # {name, serving, calories}
    words: list[str]  # of the name
    head: list[str]  # of the name before the first comma
    searched: list[str]  # of the name and its other names
    indian: bool


def _food(name: str, serving: str, calories: int, other_names: str = "", indian: bool = False):
    words = split_words(name)
    return _Food(
        {"name": name, "serving": serving, "calories": calories},
        words,
        split_words(name.split(",")[0]),
        words + split_words(other_names),
        indian,
    )


@lru_cache(maxsize=1)  # read once; an error is not kept
def _foods() -> tuple[_Food, ...]:
    indian = [_food(*row, indian=True) for row in _read("indian_foods.json")]
    # A dish in both lists is shown once: "Dosa, plain" is "Plain dosa".
    names = {tuple(sorted(food.words)) for food in indian}
    usda = (_food(*row) for row in _read("foods.json"))
    return (*indian, *(food for food in usda if tuple(sorted(food.words)) not in names))


def search(query: str) -> list[dict]:
    """Best matches first, as {name, serving, calories per serving}.

    A word matches the start of a word in the name. Foods with only some of the
    words are returned when none has them all.
    """
    wanted = split_words(query)
    if not wanted:
        return []

    def order(food: _Food) -> tuple:
        return (
            any(part not in food.searched for part in wanted),  # whole words first
            food.words != wanted,  # then the very name
            # "Rice, cooked" is rice, and "Tea, hot, leaf, green" is green tea.
            food.head not in (wanted, wanted[-1:]),
            food.words[: len(wanted)] != wanted,
            not food.indian,
            "nfs" not in food.words,  # "not further specified": the general entry
            PLAIN_WORDS.isdisjoint(food.words),
            len(food.words),
        )

    matched = [
        (sum(any(word.startswith(part) for word in food.searched) for part in wanted), food)
        for food in _foods()
    ]
    most = max((count for count, _ in matched), default=0)
    if most == 0:
        return []
    best = sorted((food for count, food in matched if count == most), key=order)
    return [dict(food.result) for food in best[:RESULT_LIMIT]]
