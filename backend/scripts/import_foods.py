"""Download the USDA everyday-food list and write app/data/foods.json.

Run from backend/:  .\\.venv\\Scripts\\python scripts\\import_foods.py [zip file]

The data is USDA FoodData Central's FNDDS survey foods (public domain). For a
newer release, change DATASET_URL: https://fdc.nal.usda.gov/download-datasets
"""
import io
import json
import math
import sys
import zipfile
from pathlib import Path
from urllib.request import urlopen

DATASET_URL = (
    "https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_survey_food_json_2024-10-31.zip"
)
OUTPUT = Path(__file__).resolve().parents[1] / "app" / "data" / "foods.json"


def serving_of(food: dict) -> tuple[str, float]:
    """The food's usual household measure and its grams, or 100 g.

    Drinks list "1 fl oz" first, so a cup or another whole drink is taken
    instead: a sip of tea would round to 0 kcal and be lost.
    """
    measures = sorted(
        (
            portion
            for portion in food.get("foodPortions") or []
            if portion.get("gramWeight")
            and portion.get("portionDescription") not in (None, "Quantity not specified")
        ),
        key=lambda portion: portion.get("sequenceNumber") or math.inf,
    )
    if not measures:
        return "100 g", 100
    first = measures[0]
    if first["portionDescription"].startswith("1 fl oz"):
        whole = [m for m in measures if not m["portionDescription"].startswith("1 fl oz")]
        cups = [m for m in whole if m["portionDescription"] == "1 cup"]
        first = (cups or whole or measures)[0]
    return first["portionDescription"][:50], first["gramWeight"]


def convert(food: dict) -> list | None:
    """[name, serving, calories per serving], or None if the app cannot hold it."""
    # Energy in the dataset is per 100 g.
    per_100g = next(
        (
            item.get("amount")
            for item in food.get("foodNutrients") or []
            if item["nutrient"].get("unitName", "").lower() == "kcal"
        ),
        None,
    )
    name = " ".join(food.get("description", "").split())[:100]
    if per_100g is None or not name:
        return None
    serving, grams = serving_of(food)
    calories = math.floor(per_100g * grams / 100 + 0.5)
    # The same limits as a food that is typed in.
    return [name, serving, calories] if 1 <= calories <= 5000 else None


def main() -> None:
    if len(sys.argv) > 1:
        data = Path(sys.argv[1]).read_bytes()
    else:
        with urlopen(DATASET_URL, timeout=120) as response:
            data = response.read()
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        source = json.loads(archive.read(archive.namelist()[0]))["SurveyFoods"]

    foods = [row for food in source if (row := convert(food))]
    OUTPUT.parent.mkdir(exist_ok=True)
    lines = ",\n".join(json.dumps(row, ensure_ascii=False) for row in foods)
    OUTPUT.write_text(f"[\n{lines}\n]\n", encoding="utf-8")
    print(f"Wrote {len(foods)} of {len(source)} foods to {OUTPUT}")


if __name__ == "__main__":
    main()
