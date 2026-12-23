import type { FoundNutrition } from "../../supabase/functions/extract-recipe/nutrition.ts";
import type { Ingredient, Nutrition, NutritionValues } from "./types.ts";
import { showAmount } from "./units.ts";

export type { FoundNutrition };
export type NutrientKey = keyof NutritionValues;

export const NUTRIENTS: { key: NutrientKey; label: string; unit: string; partOf?: NutrientKey }[] = [
  { key: "calories", label: "Calories", unit: "kcal" },
  { key: "protein", label: "Protein", unit: "g" },
  { key: "carbs", label: "Carbs", unit: "g" },
  { key: "sugar", label: "Sugar", unit: "g", partOf: "carbs" },
  { key: "fiber", label: "Fiber", unit: "g", partOf: "carbs" },
  { key: "fat", label: "Fat", unit: "g" },
  { key: "saturatedFat", label: "Saturated fat", unit: "g", partOf: "fat" },
  { key: "sodium", label: "Sodium", unit: "mg" },
];

export const SOURCE_TEXT: Record<Nutrition["source"], string> = {
  printed: "Taken from printed nutrition facts.",
  estimate: "Estimated from the ingredients, so treat these as a rough guide.",
  typed: "Entered or changed by hand.",
};

const mapValues = (change: (key: NutrientKey) => number | null) =>
  Object.fromEntries(NUTRIENTS.map(({ key }) => [key, change(key)])) as unknown as NutritionValues;

/** An estimate isn't good to the last calorie, so it isn't shown that way. */
function roughly(n: number, key: NutrientKey): number {
  if (key === "calories") return Math.round(n / 5) * 5;
  if (key === "sodium") return Math.round(n / 10) * 10;
  return n < 1 ? Math.round(n * 10) / 10 : Math.round(n);
}

export function nutritionFrom(found: FoundNutrition, portions: number): Nutrition {
  const raw = found.source === "printed" ? found.per_portion : found.total;
  const read = (key: NutrientKey) => raw[key === "saturatedFat" ? "saturated_fat" : key] ?? null;
  return {
    source: found.source,
    outdated: false,
    values: mapValues((key) => {
      const n = read(key);
      if (n === null) return null;
      return found.source === "printed" ? Math.round(n * 10) / 10 : roughly(n / portions, key);
    }),
  };
}

/** An ingredient in words, as sent for an estimate. */
export function ingredientLine(ing: Ingredient): string {
  return `${showAmount(ing)} ${ing.item}${ing.note ? ` (${ing.note})` : ""}`.trim();
}

// ---- The form keeps what was typed, so "1." isn't lost on the way to "1.5" ----

export interface NutritionFields {
  source: Nutrition["source"];
  outdated: boolean;
  text: Record<NutrientKey, string>;
}

const mapText = (read: (key: NutrientKey) => string) =>
  Object.fromEntries(NUTRIENTS.map(({ key }) => [key, read(key)])) as Record<NutrientKey, string>;

export const NO_FIELDS = mapText(() => "");

export const fieldsFrom = ({ source, outdated, values }: Nutrition): NutritionFields => ({
  source, outdated, text: mapText((key) => String(values[key] ?? "")),
});

/** Null when nothing usable was typed. */
export function readFields(text: Record<NutrientKey, string>): NutritionValues | null {
  const values = mapValues((key) => {
    const typed = text[key].trim().replace(",", ".");
    return /^(\d+\.?\d*|\.\d+)$/.test(typed) ? Number(typed) : null;
  });
  return Object.values(values).some((v) => v !== null) ? values : null;
}
