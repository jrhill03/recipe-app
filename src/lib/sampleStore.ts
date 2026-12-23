import type { ImportedRecipe } from "./imported.ts";
import type { FoundNutrition } from "./nutrition.ts";
import type { Store } from "./store.ts";
import type { Ingredient, Nutrition, Recipe } from "./types.ts";
import { parseAmount } from "./units.ts";

/** "2 | cup | bean sprouts | rinsed" */
const ings = (text: string): Ingredient[] =>
  text.trim().split("\n").map((line) => {
    const [amount, unit, item, note = ""] = line.split("|").map((s) => s.trim());
    return { ...parseAmount(amount)!, unit, item, note };
  });

const make = (id: string, name: string, foodTypes: string[], mealTags: string[], portions: number, ingredients: string, steps: string[], nutrition: Nutrition | null = null, source = ""): Recipe => ({
  id, name, foodTypes, mealTags, portions, ingredients: ings(ingredients), steps, source, nutrition, photoPath: null, updatedAt: "",
});

const RECIPES: Recipe[] = [
  make("pad-thai", "Chicken pad thai", ["Thai"], ["Dinner"], 4, `
    250 | g | rice noodles
    450 | g | chicken thighs | sliced
    3 | TBSP | fish sauce
    3 | TBSP | tamarind paste
    2 | TBSP | brown sugar
    2 | | eggs | beaten
    2 | cup | bean sprouts | rinsed
    1/4 | cup | roasted peanuts | chopped
    2 | | limes | cut into wedges
    | | chili flakes | to taste`, [
    "Soak the noodles in warm water for 30 minutes, then drain.",
    "Stir the fish sauce, tamarind and sugar together until the sugar dissolves.",
    "Fry the chicken over high heat until browned and cooked through, about 6 minutes.",
    "Push the chicken aside, scramble the eggs in the space, then add the noodles and sauce.",
    "Toss for 2 minutes, fold in the bean sprouts, and serve with peanuts and lime."], { source: "estimate", outdated: false, values: { calories: 570, protein: 34, carbs: 71, fat: 17, saturatedFat: 4, fiber: 4, sugar: 15, sodium: 1240 } }),
  make("tacos", "Weeknight beef tacos", ["Mexican"], ["Dinner"], 4, `
    500 | g | ground beef
    2 | tsp | chili powder
    1 | tsp | ground cumin
    1/2 | tsp | salt
    1/2 | cup | tomato sauce
    8 | | corn tortillas | warmed
    1 | cup | cheddar | grated
    1 | | lime | cut into wedges`, [
    "Brown the beef over medium-high heat for 8 minutes, breaking it up as it cooks.",
    "Stir in the spices and salt for 1 minute, then add the tomato sauce.",
    "Simmer for 5 minutes until thick.",
    "Fill the tortillas and top with cheddar and lime."]),
  make("pancakes", "Buttermilk pancakes", ["American"], ["Breakfast"], 4, `
    2 | cup | flour
    2 | TBSP | sugar
    2 | tsp | baking powder
    1/2 | tsp | salt
    2 | cup | buttermilk
    2 | | eggs
    3 | TBSP | butter | melted`, [
    "Whisk the dry ingredients together in a large bowl.",
    "Whisk the buttermilk, eggs and butter, then pour into the dry mix and stir until just combined.",
    "Cook 1/4 cup at a time over medium heat until bubbles form, then flip and cook 1 minute more."]),
  make("stir-fry", "Ginger chicken stir-fry", ["Chinese"], ["Lunch", "Dinner"], 2, `
    300 | g | chicken breast | thinly sliced
    2 | TBSP | soy sauce
    1 | TBSP | rice vinegar
    1 | TBSP | fresh ginger | grated
    2-3 | clove | garlic | minced
    1 | | red bell pepper | sliced
    2 | cup | broccoli florets`, [
    "Mix the soy sauce, vinegar, ginger and garlic.",
    "Stir-fry the chicken over high heat for 4 minutes, then set it aside.",
    "Cook the vegetables for 3 minutes, return the chicken, add the sauce and toss for 1 minute."]),
  make("taco-seasoning", "Taco seasoning", ["Mexican"], ["Pantry"], 8, `
    1/4 | cup | chili powder
    2 | TBSP | ground cumin
    1 | TBSP | smoked paprika
    2 | tsp | garlic powder
    2 | tsp | salt`, ["Stir everything together and keep in a sealed jar for up to 6 months."]),
  make("guacamole", "Guacamole", ["Mexican"], ["Snack"], 4, `
    3 | | ripe avocados
    1 | | lime | juiced
    1/4 | cup | red onion | finely chopped
    2 | TBSP | cilantro | chopped
    1/2 | tsp | salt`, ["Mash the avocados with the lime juice and salt.", "Fold in the onion and cilantro, and serve right away."]),
];

const EXAMPLE: ImportedRecipe = {
  name: "Slow-braised beef ragu",
  food_types: ["Italian"],
  meal_tags: ["Dinner"],
  portions: 6,
  ingredients: [
    { amount: 2.5, amount_max: null, unit: "lb", item: "beef chuck", note: "cut into large pieces", kind: "meat" },
    { amount: 30, amount_max: null, unit: "ml", item: "olive oil", note: "", kind: "seasoning_or_sauce" },
    { amount: 1, amount_max: null, unit: "", item: "onion", note: "finely chopped", kind: "other" },
    { amount: 3, amount_max: 4, unit: "cloves", item: "garlic", note: "minced", kind: "seasoning_or_sauce" },
    { amount: 1, amount_max: null, unit: "can", item: "crushed tomatoes", note: "", kind: "other" },
    { amount: 120, amount_max: null, unit: "ml", item: "red wine", note: "", kind: "seasoning_or_sauce" },
    { amount: 2, amount_max: null, unit: "teaspoons", item: "dried oregano", note: "", kind: "seasoning_or_sauce" },
    { amount: null, amount_max: null, unit: "", item: "salt and pepper", note: "to taste", kind: "seasoning_or_sauce" },
  ],
  steps: [
    "Season the beef and brown it in the oil on all sides, about 10 minutes. Set it aside.",
    "Soften the onion for 8 minutes, then add the garlic and oregano for 1 minute.",
    "Pour in the wine and let it reduce by half.",
    "Add the tomatoes and beef, cover, and cook at 325°F for 3 hours.",
    "Shred the beef into the sauce and serve over pasta.",
  ],
  source: "Example cookbook, page 112",
  unclear: ["The size of the can of tomatoes was cut off at the edge of the page."],
  nutrition: { source: "estimate", total: { calories: 3360, protein: 252, carbs: 72, fat: 210, saturated_fat: 78, fiber: 18, sugar: 39, sodium: 2760 } },
};

const EXAMPLE_LABEL: FoundNutrition = {
  source: "printed",
  per_portion: { calories: 480, protein: 28, carbs: 46, fat: 19, saturated_fat: 7, fiber: 5, sugar: 8, sodium: 690 },
};
const EXAMPLE_ESTIMATE: FoundNutrition = {
  source: "estimate",
  total: { calories: 2130, protein: 118, carbs: 186, fat: 98, saturated_fat: 41, fiber: 22, sugar: 24, sodium: 3080 },
};
const pause = () => new Promise((done) => setTimeout(done, 1200));

export function createSampleStore(): Store {
  let recipes = RECIPES;
  const photos: Record<string, string> = {};
  const notHere = async () => { throw new Error("There are no accounts in the sample version."); };
  return {
    watchSession(onChange) {
      onChange({ state: "ready", email: "you@example.com" });
      return () => {};
    },
    signIn: notHere,
    signOut: notHere,
    changePassword: notHere,
    list: async () => recipes,
    async save(existing, content, photo) {
      let photoPath = photo.type === "keep" ? (existing?.photoPath ?? null) : null;
      if (photo.type === "replace") {
        photoPath = crypto.randomUUID();
        photos[photoPath] = URL.createObjectURL(photo.blob);
      }
      const { name, foodTypes, mealTags, portions, ingredients, steps, source, nutrition } = content;
      const saved: Recipe = { id: existing?.id ?? crypto.randomUUID(), name, foodTypes, mealTags, portions, ingredients, steps, source, nutrition, photoPath, updatedAt: "" };
      recipes = [...recipes.filter((r) => r.id !== saved.id), saved];
      return saved;
    },
    async remove(recipe) {
      recipes = recipes.filter((r) => r.id !== recipe.id);
    },
    photoUrls: async (paths) => Object.fromEntries(paths.map((p) => [p, photos[p]])),
    async importRecipe() {
      await pause();
      return EXAMPLE;
    },
    async estimateNutrition() {
      await pause();
      return EXAMPLE_ESTIMATE;
    },
    async readLabel() {
      await pause();
      return EXAMPLE_LABEL;
    },
  };
}
