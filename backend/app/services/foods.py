"""The built-in food list. Calories are approximate and per serving.

An id is stored with each meal, so do not rename or reuse one.
"""
from typing import NamedTuple


class Food(NamedTuple):
    id: str
    name: str
    serving: str
    calories: int


FOODS = (
    Food("chapati", "Chapati", "1 medium", 120),
    Food("white-rice", "White rice (cooked)", "1 cup", 205),
    Food("brown-rice", "Brown rice (cooked)", "1 cup", 215),
    Food("whole-wheat-bread", "Whole wheat bread", "1 slice", 80),
    Food("white-bread", "White bread", "1 slice", 75),
    Food("oatmeal", "Oatmeal (cooked)", "1 cup", 160),
    Food("idli", "Idli", "1 piece", 60),
    Food("plain-dosa", "Plain dosa", "1 medium", 170),
    Food("poha", "Poha", "1 cup", 250),
    Food("dal", "Dal (cooked)", "1 cup", 200),
    Food("chickpeas", "Chickpeas (cooked)", "1 cup", 270),
    Food("kidney-beans", "Kidney beans (cooked)", "1 cup", 225),
    Food("mixed-vegetable-curry", "Mixed vegetable curry", "1 cup", 180),
    Food("paneer", "Paneer", "100 g", 295),
    Food("plain-yogurt", "Plain yogurt", "1 cup", 150),
    Food("whole-milk", "Whole milk", "1 cup (250 ml)", 150),
    Food("boiled-egg", "Boiled egg", "1 large", 78),
    Food("chicken-breast", "Chicken breast (cooked)", "100 g", 165),
    Food("fish", "Fish (cooked)", "100 g", 150),
    Food("apple", "Apple", "1 medium", 95),
    Food("banana", "Banana", "1 medium", 105),
    Food("orange", "Orange", "1 medium", 62),
    Food("green-salad", "Green salad", "1 bowl", 35),
    Food("boiled-potato", "Boiled potato", "1 medium", 130),
    Food("almonds", "Almonds", "10 pieces", 70),
    Food("peanut-butter", "Peanut butter", "1 tablespoon", 95),
    Food("tea-with-milk-and-sugar", "Tea with milk and sugar", "1 cup", 60),
    Food("black-coffee", "Black coffee", "1 cup", 2),
    Food("samosa", "Samosa", "1 piece", 260),
    Food("pizza", "Pizza", "1 slice", 285),
)

FOODS_BY_ID = {food.id: food for food in FOODS}
