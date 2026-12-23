import { expect, it } from "vitest";
import { draftFromImport, type ImportedRecipe } from "../src/lib/imported.ts";
import { ingredientLine, NO_FIELDS, nutritionFrom, readFields } from "../src/lib/nutrition.ts";
import { recipeData } from "../supabase/functions/extract-recipe/page.ts";
import { estimated, printed } from "../supabase/functions/extract-recipe/nutrition.ts";

const food = (calories: number, sodium = 0) => ({ calories, protein: 10, carbs: 1, fat: 2, saturated_fat: 0.2, fiber: 0, sugar: 0, sodium });

it("adds up the ingredients and divides by the portions", () => {
  const found = estimated([food(803, 1000), food(400, 14)], 2)!;
  expect(found).toMatchObject({ source: "estimate", total: { calories: 1203, protein: 20, sodium: 1014 } });
  expect(nutritionFrom(found, 4)).toMatchObject({ source: "estimate", outdated: false, values: { calories: 300, protein: 5, saturatedFat: 0.1, sodium: 250 } });
});
it("gives no estimate when an ingredient is missing or unusable", () => {
  expect(estimated([food(1)], 2)).toBeNull();
  expect(estimated([food(1), { ...food(1), calories: -5 }], 2)).toBeNull();
  expect(estimated([], 0)).toBeNull();
  expect(estimated(undefined, 1)).toBeNull();
});
it("keeps printed facts as they are, with gaps", () => {
  const found = printed({ calories: 412, protein: 9.5, fat: null })!;
  expect(nutritionFrom(found, 6).values).toMatchObject({ calories: 412, protein: 9.5, fat: null, sodium: null });
  expect(printed(null)).toBeNull();
  expect(printed({ calories: null })).toBeNull();
});
it("imports a recipe with or without nutrition", () => {
  const recipe: ImportedRecipe = { name: "Pie", food_types: [], meal_tags: [], portions: null, ingredients: [], steps: [], source: "", unclear: [] };
  expect(draftFromImport(recipe).content.nutrition).toBeNull();
  // With no portions given, the estimate is split over the 4 that the form starts with.
  expect(draftFromImport({ ...recipe, nutrition: estimated([food(2000)], 1) }).content.nutrition?.values.calories).toBe(500);
});
it("passes on nutrition that a website gives", () => {
  const html = `<script type="application/ld+json">{"@type":"Recipe","recipeIngredient":["1 egg"],"nutrition":{"calories":"90 kcal"}}</script>`;
  expect(JSON.parse(recipeData(html)!).nutrition).toEqual({ calories: "90 kcal" });
});
it("reads typed values", () => {
  expect(readFields({ ...NO_FIELDS, calories: "520", fat: "1,5" })).toMatchObject({ calories: 520, fat: 1.5, protein: null });
  expect(readFields({ ...NO_FIELDS, calories: "lots" })).toBeNull();
  expect(readFields(NO_FIELDS)).toBeNull();
});
it("writes an ingredient in words", () =>
  expect(ingredientLine({ amount: 1.5, amountMax: null, unit: "cup", item: "rice", note: "rinsed" })).toBe("1½ cups rice (rinsed)"));
