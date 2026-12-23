export interface Ingredient {
  amount: number | null;
  /** Upper end of a range such as "2-3 cloves". */
  amountMax: number | null;
  unit: string;
  item: string;
  note: string;
}

export interface RecipeContent {
  name: string;
  foodTypes: string[];
  mealTags: string[];
  portions: number;
  ingredients: Ingredient[];
  steps: string[];
  source: string;
}

export interface Recipe extends RecipeContent {
  id: string;
  photoPath: string | null;
  updatedAt: string;
}

export type PhotoChange = { type: "keep" } | { type: "remove" } | { type: "replace"; blob: Blob };

export type ImportRequest = { images: string[] } | { url: string } | { text: string };

export const DEFAULT_MEALS = ["Breakfast", "Lunch", "Dinner", "Snack", "Pantry"];
export const DEFAULT_FOOD_TYPES = ["American", "Chinese", "Italian", "Mexican", "Thai"];
