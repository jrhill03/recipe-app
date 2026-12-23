import type { Ingredient } from "./types.ts";

export const UNIT_CHOICES = ["tsp", "TBSP", "cup", "g", "kg", "ml", "l", "fl oz", "oz", "lb", "pinch", "clove", "slice", "can"];

const ALIASES: Record<string, string> = {
  teaspoon: "tsp", tsp: "tsp",
  tablespoon: "TBSP", tbsp: "TBSP", tbs: "TBSP", tbl: "TBSP",
  cup: "cup", c: "cup",
  gram: "g", gramme: "g", g: "g", gr: "g", gm: "g",
  kilogram: "kg", kilo: "kg", kg: "kg",
  milliliter: "ml", millilitre: "ml", ml: "ml",
  liter: "l", litre: "l", l: "l",
  ounce: "oz", oz: "oz",
  pound: "lb", lb: "lb",
  "fluid ounce": "fl oz", "fl oz": "fl oz", "fluid oz": "fl oz",
};

/** "Tablespoons" and "tbsp." both become "TBSP". Unknown units are left alone. */
export function canonicalUnit(raw: string): string {
  const text = raw.trim().replace(/\s+/g, " ");
  if (text === "T") return "TBSP";
  if (text === "t") return "tsp";
  const key = text.toLowerCase().replace(/\./g, "");
  return ALIASES[key] ?? ALIASES[key.replace(/s$/, "")] ?? text;
}

const GLYPHS: [number, string, string][] = [
  [1 / 8, "⅛", "1/8"], [1 / 4, "¼", "1/4"], [1 / 3, "⅓", "1/3"], [1 / 2, "½", "1/2"], [2 / 3, "⅔", "2/3"], [3 / 4, "¾", "3/4"],
];
const GLYPH_VALUES: Record<string, number> = {
  "⅛": 1 / 8, "¼": 1 / 4, "⅓": 1 / 3, "⅜": 3 / 8, "½": 1 / 2, "⅝": 5 / 8, "⅔": 2 / 3, "¾": 3 / 4, "⅞": 7 / 8,
};

const METRIC = new Set(["g", "kg", "ml", "l"]);

export function formatNumber(n: number, unit = "", style: "glyph" | "plain" = "glyph"): string {
  if (!METRIC.has(unit)) {
    const whole = Math.floor(n + 0.02);
    const rest = n - whole;
    if (Math.abs(rest) <= 0.02 && whole > 0) return String(whole);
    for (const [value, glyph, plain] of GLYPHS) {
      if (Math.abs(rest - value) <= 0.02) {
        if (style === "glyph") return `${whole || ""}${glyph}`;
        return whole ? `${whole} ${plain}` : plain;
      }
    }
  }
  return String(n < 0.1 ? Number(n.toPrecision(1)) : Number(n.toFixed(2)));
}

function parseOne(raw: string): number | null {
  let text = raw.trim().replace(",", ".");
  let glyph = 0;
  const last = text.slice(-1);
  if (last in GLYPH_VALUES) {
    glyph = GLYPH_VALUES[last];
    text = text.slice(0, -1).trim();
    if (!text) return glyph;
    return /^\d+$/.test(text) ? Number(text) + glyph : null;
  }
  const mixed = text.match(/^(?:(\d+)\s+)?(\d+)\s*[/⁄]\s*(\d+)$/);
  if (mixed) return Number(mixed[3]) === 0 ? null : Number(mixed[1] ?? 0) + Number(mixed[2]) / Number(mixed[3]);
  return /^(\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : null;
}

/** Reads "2", "1 1/2", "1½" or "2-3". Returns null when it is not an amount. */
export function parseAmount(raw: string): { amount: number | null; amountMax: number | null } | null {
  if (!raw.trim()) return { amount: null, amountMax: null };
  const parts = raw.split(/\s*(?:-|–|—|\bto\b)\s*/);
  if (parts.length > 2) return null;
  const amount = parseOne(parts[0]);
  if (!amount) return null;
  if (parts.length === 1) return { amount, amountMax: null };
  const amountMax = parseOne(parts[1]);
  return amountMax && amountMax > amount ? { amount, amountMax } : null;
}

export function amountInput(ing: Ingredient): string {
  if (ing.amount === null) return "";
  const from = formatNumber(ing.amount, ing.unit, "plain");
  return ing.amountMax === null ? from : `${from}-${formatNumber(ing.amountMax, ing.unit, "plain")}`;
}

// ---- Showing amounts, scaled to a number of portions ----

const TSP: Record<string, number> = { tsp: 1, TBSP: 3, cup: 48 };

type Piece = [number, string];

/** The closest measure a kitchen has, when it is near enough. */
function snap(n: number, fractions: readonly number[], tolerance: number): number | null {
  const whole = Math.floor(n);
  const near = [0, ...fractions, 1].map((f) => whole + f).filter((v) => v > 0 && Math.abs(n - v) <= tolerance);
  return near.sort((a, b) => Math.abs(n - a) - Math.abs(n - b))[0] ?? null;
}
const CUPS = [1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4];

/** Breaks a volume into measures a kitchen has, such as 1 cup + 2 TBSP. */
function spoonPieces(tsp: number): Piece[] {
  const cups = tsp / 48;
  const wholeCups = snap(cups, CUPS, Math.min(0.01, cups * 0.03));
  if (wholeCups) return [[wholeCups, "cup"]];
  const pieces: Piece[] = [];
  let rest = Math.max(1, Math.round(tsp * 8)) / 8;
  if (rest >= 12) {
    const quarters = Math.floor(rest / 12);
    pieces.push([quarters / 4, "cup"]);
    rest -= quarters * 12;
    // Next to a cup measure, an eighth of a teaspoon is noise.
    rest = Math.round(rest * 2) / 2;
  }
  const spoons = rest / 3;
  if (spoons >= 1 && snap(spoons, [1 / 2], 0.01)) {
    pieces.push([spoons, "TBSP"]);
  } else {
    if (spoons >= 1) {
      pieces.push([Math.floor(spoons), "TBSP"]);
      rest -= Math.floor(spoons) * 3;
    }
    if (rest > 0) pieces.push([rest, "tsp"]);
  }
  return pieces;
}

function metricPieces(n: number, small: string, big: string): Piece[] {
  if (n >= 999.5) return [[Number((n / 1000).toFixed(2)), big]];
  return [[n >= 10 ? Math.round(n) : Number(n.toFixed(1)), small]];
}

function scaledPieces(amount: number, unit: string): Piece[] {
  if (unit in TSP) return spoonPieces(amount * TSP[unit]);
  if (unit === "g" || unit === "kg") return metricPieces(unit === "kg" ? amount * 1000 : amount, "g", "kg");
  if (unit === "ml" || unit === "l") return metricPieces(unit === "l" ? amount * 1000 : amount, "ml", "l");
  return [[amount, unit]];
}

const PLURALS = new Set(["cup", "clove", "slice", "can", "pinch"]);
function unitLabel(unit: string, n: number): string {
  if (n <= 1 || !PLURALS.has(unit)) return unit;
  return unit === "pinch" ? "pinches" : `${unit}s`;
}

const showPieces = (pieces: Piece[]) =>
  pieces.map(([n, unit]) => `${formatNumber(n, unit)} ${unitLabel(unit, n)}`.trim()).join(" + ");

/** The amount as shown on a recipe. A factor of 1 shows it exactly as saved. */
export function showAmount(ing: Ingredient, factor = 1): string {
  if (ing.amount === null) return ing.unit;
  const pieces = (n: number): Piece[] => (Math.abs(factor - 1) < 1e-9 ? [[n, ing.unit]] : scaledPieces(n * factor, ing.unit));
  const from = pieces(ing.amount);
  if (ing.amountMax === null) return showPieces(from);
  const to = pieces(ing.amountMax);
  if (from.length === 1 && to.length === 1 && from[0][1] === to[0][1]) {
    return `${formatNumber(...from[0])}–${showPieces(to)}`;
  }
  return `${showPieces(from)} to ${showPieces(to)}`;
}

// ---- Converting imported amounts to the units used in this kitchen ----

export type IngredientKind = "seasoning_or_sauce" | "meat" | "other";

const TSP_FROM: Record<string, number> = { ...TSP, ml: 1 / 5, l: 200, "fl oz": 6 };
const GRAMS_FROM: Record<string, number> = { g: 1, kg: 1000, oz: 28.35, lb: 453.6 };

function toGrams(ing: Ingredient): Ingredient {
  const per = GRAMS_FROM[ing.unit];
  const grams = (n: number) => {
    const g = n * per;
    return g >= 50 ? Math.round(g / 5) * 5 : Math.round(g);
  };
  const from = grams(ing.amount!);
  const to = ing.amountMax === null ? null : grams(ing.amountMax);
  if (from < 1000) return { ...ing, amount: from, amountMax: to, unit: "g" };
  return { ...ing, amount: from / 1000, amountMax: to === null ? null : to / 1000, unit: "kg" };
}

function toSpoons(ing: Ingredient): Ingredient {
  const per = TSP_FROM[ing.unit];
  const from = ing.amount! * per;
  const to = ing.amountMax === null ? null : ing.amountMax * per;
  // Cookbooks round between systems (250 ml is "1 cup"), so allow 5 percent.
  for (const [unit, size, fractions] of [["cup", 48, CUPS], ["TBSP", 3, [1 / 2]]] as const) {
    const values = (to === null ? [from] : [from, to]).map((v) => snap(v / size, fractions, (v / size) * 0.05));
    if (values.every((v) => v !== null && (unit === "cup" || v >= 1))) {
      return { ...ing, amount: values[0], amountMax: values[1] ?? null, unit };
    }
  }
  const useSpoons = from >= 6;
  const step = useSpoons ? 2 : 4;
  const round = (n: number) => Math.max(1, Math.round((n / (useSpoons ? 3 : 1)) * step)) / step;
  const amount = round(from);
  const amountMax = to === null || round(to) <= amount ? null : round(to);
  return { ...ing, amount, amountMax, unit: useSpoons ? "TBSP" : "tsp" };
}

/** Seasonings and sauces go to tsp, TBSP and cups. Meat goes to g and kg. The rest stays as written. */
export function convertImported(ing: Ingredient, kind: IngredientKind): Ingredient {
  const clean = { ...ing, unit: canonicalUnit(ing.unit) };
  if (clean.amount === null) return clean;
  if (kind === "meat" && (clean.unit === "lb" || clean.unit === "oz")) return toGrams(clean);
  if (kind === "seasoning_or_sauce" && ["ml", "l", "fl oz"].includes(clean.unit)) return toSpoons(clean);
  return clean;
}

const MEAT = /\b(beef|steaks?|pork|bacon|ham|sausages?|chorizo|chicken|turkey|duck|lamb|veal|mince|ground meat|brisket|ribs?|venison|meatballs?)\b/i;
const NOT_MEAT = /\b(stock|broth|bouillon|seasoning|rub|gravy|powder)\b/i;

/** For recipes typed by hand: the same meat in grams, or null when that does not apply. */
export function meatInGrams(ing: Ingredient): Ingredient | null {
  const unit = canonicalUnit(ing.unit);
  if (ing.amount === null || (unit !== "lb" && unit !== "oz")) return null;
  return MEAT.test(ing.item) && !NOT_MEAT.test(ing.item) ? toGrams({ ...ing, unit }) : null;
}
