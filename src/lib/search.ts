import type { Recipe } from "./types.ts";

export interface Search {
  name: string;
  foodTypes: string[];
  mealTags: string[];
  ingredients: string[];
}

export interface Match {
  recipe: Recipe;
  /** How many of the searched ingredients this recipe uses. */
  found: string[];
}

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** A rough singular, good enough to compare two words. "chilies" and "chili" agree. */
function singular(word: string): string {
  if (word === "leaves") return "leaf";
  return stem(word).replace(/y$/, "i");
}

function stem(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && /(oes|ches|shes|xes|sses)$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !/(ss|us|is)$/.test(word)) return word.slice(0, -1);
  return word;
}

const words = (text: string) => (plain(text).match(/[\p{L}\p{N}]+/gu) ?? []).map(singular);

/** Whole words, so "egg" finds "eggs" but not "eggplant". */
export function usesIngredient(recipe: Recipe, term: string): boolean {
  const wanted = words(term);
  return wanted.length > 0 && recipe.ingredients.some((ing) => {
    const have = new Set(words(ing.item));
    return wanted.every((word) => have.has(word));
  });
}

const overlaps = (chosen: string[], have: string[]) =>
  chosen.length === 0 || have.some((tag) => chosen.some((c) => plain(c) === plain(tag)));

/** Every filter must fit. With ingredients, the closest matches come first. */
export function searchRecipes(recipes: Recipe[], search: Search): Match[] {
  const nameParts = plain(search.name).split(/\s+/).filter(Boolean);
  return recipes
    .filter((r) => {
      const name = plain(r.name);
      return nameParts.every((part) => name.includes(part)) && overlaps(search.foodTypes, r.foodTypes) && overlaps(search.mealTags, r.mealTags);
    })
    .map((recipe) => ({ recipe, found: search.ingredients.filter((term) => usesIngredient(recipe, term)) }))
    .filter((m) => search.ingredients.length === 0 || m.found.length > 0)
    .sort((a, b) => b.found.length - a.found.length || a.recipe.name.localeCompare(b.recipe.name));
}

/** The starting tags plus every tag already used, without repeats. */
export function allTags(defaults: string[], used: string[][]): string[] {
  const seen = new Map<string, string>();
  for (const tag of [...defaults, ...used.flat()]) if (!seen.has(plain(tag))) seen.set(plain(tag), tag);
  return [...seen.values()];
}
