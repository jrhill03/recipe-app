import type { Draft } from "./draft.ts";
import { nutritionFrom, type FoundNutrition } from "./nutrition.ts";
import type { Ingredient } from "./types.ts";
import { convertImported, showAmount, type IngredientKind } from "./units.ts";

/** What the extract-recipe function sends back. */
export interface ImportedRecipe {
  name: string;
  food_types: string[];
  meal_tags: string[];
  portions: number | null;
  ingredients: {
    amount: number | null;
    amount_max: number | null;
    unit: string;
    item: string;
    note: string;
    kind: IngredientKind;
  }[];
  steps: string[];
  source: string;
  unclear: string[];
  nutrition?: FoundNutrition | null;
}

export function draftFromImport(recipe: ImportedRecipe): Draft {
  const written: (string | null)[] = [];
  const ingredients: Ingredient[] = recipe.ingredients.map((raw) => {
    const original: Ingredient = {
      amount: raw.amount && raw.amount > 0 ? raw.amount : null,
      amountMax: raw.amount && raw.amount_max && raw.amount_max > raw.amount ? raw.amount_max : null,
      unit: raw.unit.trim(),
      item: raw.item.trim(),
      note: raw.note.trim(),
    };
    const converted = convertImported(original, raw.kind);
    const changed = converted.amount !== original.amount;
    written.push(changed ? showAmount(original) : null);
    return converted;
  });
  const notes = [...recipe.unclear];
  if (!recipe.portions) notes.push("The number of portions wasn't given, so it's set to 4.");
  const portions = Math.min(999, Math.max(1, Math.round(recipe.portions ?? 4)));
  return {
    imported: true,
    notes,
    written,
    content: {
      name: recipe.name.trim(),
      foodTypes: recipe.food_types,
      mealTags: recipe.meal_tags,
      portions,
      ingredients,
      steps: recipe.steps.map((s) => s.trim()).filter(Boolean),
      source: recipe.source.trim(),
      nutrition: recipe.nutrition ? nutritionFrom(recipe.nutrition, portions) : null,
    },
  };
}
