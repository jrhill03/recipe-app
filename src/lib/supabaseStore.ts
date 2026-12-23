import { createClient, FunctionsHttpError } from "@supabase/supabase-js";
import { supabaseKey, supabaseUrl } from "../config.ts";
import type { ImportedRecipe } from "./imported.ts";
import { ingredientLine, type FoundNutrition } from "./nutrition.ts";
import { AppError, type Session, type Store } from "./store.ts";
import type { Ingredient, Nutrition, Recipe } from "./types.ts";

const BUCKET = "recipe-photos";
const WEEK = 7 * 24 * 3600;
const URL_CACHE = "recipe-photo-urls";

interface Row {
  id: string;
  name: string;
  food_types: string[];
  meal_tags: string[];
  portions: number;
  ingredients: Ingredient[];
  steps: string[];
  source: string;
  nutrition: Nutrition | null;
  photo_path: string | null;
  updated_at: string;
}

const fromRow = (r: Row): Recipe => ({
  id: r.id,
  name: r.name,
  foodTypes: r.food_types,
  mealTags: r.meal_tags,
  portions: r.portions,
  ingredients: r.ingredients,
  steps: r.steps,
  source: r.source,
  nutrition: r.nutrition ?? null,
  photoPath: r.photo_path,
  updatedAt: r.updated_at,
});

const OFFLINE = "The recipes couldn't be reached. Check your internet connection and try again.";

type CachedUrls = Record<string, { url: string; until: number }>;
function readUrlCache(): CachedUrls {
  try {
    return JSON.parse(localStorage.getItem(URL_CACHE) ?? "{}") as CachedUrls;
  } catch {
    return {};
  }
}

export function createSupabaseStore(): Store {
  const db = createClient(supabaseUrl, supabaseKey);

  const sessionFor = async (email: string | undefined): Promise<Session> => {
    if (!email) return { state: "signed-out" };
    const { data, error } = await db.rpc("is_member");
    if (error) throw new AppError(OFFLINE);
    return data ? { state: "ready", email } : { state: "not-member", email };
  };

  const askReader = async <T,>(body: object, what: "recipe" | "nutrition"): Promise<T> => {
    const { data, error } = await db.functions.invoke<T>("extract-recipe", { body });
    if (error instanceof FunctionsHttpError) {
      const answer = (await error.context.json().catch(() => null)) as { message?: string; code?: string; detail?: string } | null;
      throw new AppError(answer?.message ?? `The ${what} couldn't be read just now. Try again in a minute.`, answer?.code, answer?.detail);
    }
    if (error || !data) throw new AppError("The recipe reader couldn't be reached. Check your internet connection and try again.");
    return data;
  };

  return {
    watchSession(onChange) {
      let stopped = false;
      let current: string | undefined | null = null;
      const { data } = db.auth.onAuthStateChange((_event, session) => {
        const email = session?.user.email;
        // Signing in fires again on every return to the tab; only a real change matters.
        if (email === current) return;
        current = email;
        // Supabase holds a lock during this callback, so its client is used only afterwards.
        setTimeout(async () => {
          // If the check fails, carry on: loading the recipes will show the error.
          const next = await sessionFor(email).catch((): Session => ({ state: "ready", email: email! }));
          if (!stopped && current === email) onChange(next);
        }, 0);
      });
      return () => {
        stopped = true;
        data.subscription.unsubscribe();
      };
    },

    async signIn(email, password) {
      const { error } = await db.auth.signInWithPassword({ email: email.trim(), password });
      if (!error) return;
      throw new AppError(error.code === "invalid_credentials" ? "That email and password don't match. Check both and try again." : error.status ? error.message : OFFLINE);
    },

    async signOut() {
      await db.auth.signOut({ scope: "local" });
      try {
        localStorage.removeItem(URL_CACHE);
      } catch { /* nothing was cached */ }
    },

    async changePassword(password) {
      const { error } = await db.auth.updateUser({ password });
      if (error) throw new AppError(error.message);
    },

    async list() {
      const all: Row[] = [];
      for (;;) {
        const { data, error } = await db.from("recipes").select("*").order("name").order("id").range(all.length, all.length + 999);
        if (error) throw new AppError(OFFLINE);
        all.push(...(data as Row[]));
        if (data.length < 1000) return all.map(fromRow);
      }
    },

    async save(existing, content, photo) {
      let photoPath = existing?.photoPath ?? null;
      if (photo.type === "remove") photoPath = null;
      if (photo.type === "replace") {
        photoPath = `${crypto.randomUUID()}.jpg`;
        const { error } = await db.storage.from(BUCKET).upload(photoPath, photo.blob, { contentType: "image/jpeg", cacheControl: String(WEEK) });
        if (error) throw new AppError("The photo couldn't be uploaded, so nothing was saved. Try again.");
      }
      const row = {
        name: content.name,
        food_types: content.foodTypes,
        meal_tags: content.mealTags,
        portions: content.portions,
        ingredients: content.ingredients,
        steps: content.steps,
        source: content.source,
        nutrition: content.nutrition,
        photo_path: photoPath,
      };
      const query = existing
        ? db.from("recipes").update(row).eq("id", existing.id).eq("updated_at", existing.updatedAt)
        : db.from("recipes").insert(row);
      const { data, error } = await query.select().maybeSingle();
      if (error || !data) {
        if (photo.type === "replace" && photoPath) await db.storage.from(BUCKET).remove([photoPath]);
        if (error) throw new AppError("The recipe couldn't be saved. Check your internet connection and try again.");
        throw new AppError("This recipe was changed or removed on another device since you opened it.", "conflict");
      }
      // A leftover photo is harmless, so failing to delete it doesn't fail the save.
      if (existing?.photoPath && existing.photoPath !== photoPath) await db.storage.from(BUCKET).remove([existing.photoPath]);
      return fromRow(data as Row);
    },

    async remove(recipe) {
      const { error } = await db.from("recipes").delete().eq("id", recipe.id);
      if (error) throw new AppError("The recipe couldn't be deleted. Check your internet connection and try again.");
      if (recipe.photoPath) await db.storage.from(BUCKET).remove([recipe.photoPath]);
    },

    async photoUrls(paths) {
      // Reusing an address lets the phone reuse the photo it already downloaded.
      const cache = readUrlCache();
      const now = Date.now();
      const missing = paths.filter((p) => !cache[p] || cache[p].until < now);
      if (missing.length) {
        const { data, error } = await db.storage.from(BUCKET).createSignedUrls(missing, WEEK);
        if (error) throw new AppError(OFFLINE);
        for (const { path, signedUrl } of data) {
          if (path && signedUrl) cache[path] = { url: signedUrl, until: now + (WEEK - 24 * 3600) * 1000 };
        }
      }
      const kept = Object.fromEntries(paths.filter((p) => cache[p]).map((p) => [p, cache[p]]));
      try {
        localStorage.setItem(URL_CACHE, JSON.stringify(kept));
      } catch { /* photos still show, they just download again next time */ }
      return Object.fromEntries(Object.entries(kept).map(([p, { url }]) => [p, url]));
    },

    estimateNutrition: async (ingredients) => (await askReader<{ nutrition: FoundNutrition }>({ ingredients: ingredients.map(ingredientLine) }, "nutrition")).nutrition,
    readLabel: async (label) => (await askReader<{ nutrition: FoundNutrition }>({ label }, "nutrition")).nutrition,
    importRecipe: async (request) => (await askReader<{ recipe: ImportedRecipe }>(request, "recipe")).recipe,
  };
}
