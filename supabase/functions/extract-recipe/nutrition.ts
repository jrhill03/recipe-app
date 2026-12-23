/** Calories are kcal, sodium is mg, and the rest are g. */
export const NUTRIENTS = ["calories", "protein", "carbs", "fat", "saturated_fat", "fiber", "sugar", "sodium"] as const;
export type Amounts = Record<(typeof NUTRIENTS)[number], number | null>;

/** Printed facts are already for one portion. Estimates are for the whole recipe. */
export type FoundNutrition = { source: "printed"; per_portion: Amounts } | { source: "estimate"; total: Amounts };

function amounts(raw: unknown): Amounts | null {
  if (!raw || typeof raw !== "object") return null;
  const from = raw as Record<string, unknown>;
  const read = (key: string) => {
    const n = from[key];
    return typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null;
  };
  const found = Object.fromEntries(NUTRIENTS.map((key) => [key, read(key)])) as Amounts;
  return NUTRIENTS.some((key) => found[key] !== null) ? found : null;
}

export function printed(raw: unknown): FoundNutrition | null {
  const found = amounts(raw);
  return found && { source: "printed", per_portion: found };
}

/** Adds up the ingredients here, because models are poor at sums. A missing ingredient would make the total wrong, so then there is none. */
export function estimated(raw: unknown, ingredientCount: number): FoundNutrition | null {
  if (!Array.isArray(raw) || !ingredientCount || raw.length !== ingredientCount) return null;
  const all = raw.map(amounts);
  if (all.some((a) => !a || a.calories === null)) return null;
  const total = Object.fromEntries(NUTRIENTS.map((key) => {
    const each = all.map((a) => a![key]);
    return [key, each.includes(null) ? null : each.reduce<number>((sum, n) => sum + n!, 0)];
  })) as Amounts;
  return { source: "estimate", total };
}
