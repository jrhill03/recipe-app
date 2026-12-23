import type { ImportedRecipe } from "./imported.ts";
import type { FoundNutrition } from "./nutrition.ts";
import type { ImportRequest, Ingredient, PhotoChange, Recipe, RecipeContent } from "./types.ts";

export type Session = { state: "signed-out" } | { state: "not-member"; email: string } | { state: "ready"; email: string };

export interface Store {
  /** Calls back now and whenever someone signs in or out. Returns a function that stops it. */
  watchSession(onChange: (session: Session) => void): () => void;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  changePassword(password: string): Promise<void>;

  list(): Promise<Recipe[]>;
  /** `existing` is null for a new recipe. */
  save(existing: Recipe | null, content: RecipeContent, photo: PhotoChange): Promise<Recipe>;
  remove(recipe: Recipe): Promise<void>;
  /** Addresses for showing photos, by photo path. */
  photoUrls(paths: string[]): Promise<Record<string, string>>;
  estimateNutrition(ingredients: Ingredient[]): Promise<FoundNutrition>;
  /** Reads printed nutrition facts from a JPEG in base64. */
  readLabel(image: string): Promise<FoundNutrition>;
  importRecipe(request: ImportRequest): Promise<ImportedRecipe>;
}

/** An error whose message is written for the person using the app. */
export class AppError extends Error {
  readonly code: string;
  /** Technical details, worth showing when someone has to report the problem. */
  readonly detail: string;
  constructor(message: string, code = "", detail = "") {
    super(message);
    this.code = code;
    this.detail = detail;
  }
}
