import { expect, it } from "vitest";
import { allTags, searchRecipes, usesIngredient, type Search } from "../src/lib/search.ts";
import type { Recipe } from "../src/lib/types.ts";

const recipe = (name: string, foodTypes: string[], mealTags: string[], items: string[]): Recipe => ({
  id: name, name, foodTypes, mealTags, portions: 4, steps: ["Cook"], source: "", nutrition: null, photoPath: null, updatedAt: "",
  ingredients: items.map((item) => ({ amount: 1, amountMax: null, unit: "", item, note: "" })),
});
const all = [
  recipe("Pad thai", ["Thai"], ["Dinner"], ["chicken thighs", "limes", "eggs", "rice noodles"]),
  recipe("Tacos", ["Mexican"], ["Dinner", "Lunch"], ["ground beef", "lime"]),
  recipe("Crème brûlée", ["French"], ["Snack"], ["egg yolks", "cream"]),
  recipe("Baba ganoush", [], ["Snack"], ["eggplant", "tomatoes"]),
];
const find = (s: Partial<Search>) => searchRecipes(all, { name: "", foodTypes: [], mealTags: [], ingredients: [], ...s }).map((m) => m.recipe.name);

it("finds by part of a name, ignoring case and accents", () => {
  expect(find({ name: "THAI" })).toEqual(["Pad thai"]);
  expect(find({ name: "brulee creme" })).toEqual(["Crème brûlée"]);
});
it("puts the closest ingredient matches first and leaves out recipes with none", () =>
  expect(find({ ingredients: ["lime", "chicken"] })).toEqual(["Pad thai", "Tacos"]));
it("combines filters", () => {
  expect(find({ foodTypes: ["Thai", "Mexican"], ingredients: ["beef"] })).toEqual(["Tacos"]);
  expect(find({ mealTags: ["Snack"], ingredients: ["egg"] })).toEqual(["Crème brûlée"]);
});
it("matches whole words in singular or plural", () => {
  expect(usesIngredient(all[3], "egg")).toBe(false);
  expect(usesIngredient(all[3], "tomato")).toBe(true);
  expect(usesIngredient(all[0], "chicken thigh")).toBe(true);
});
it("lists tags once whatever their case", () => expect(allTags(["Lunch"], [["lunch", "Brunch"], ["Brunch"]])).toEqual(["Lunch", "Brunch"]));
