import { describe, expect, it } from "vitest";
import type { Ingredient } from "../src/lib/types.ts";
import { amountInput, canonicalUnit, convertImported, meatInGrams, parseAmount, showAmount } from "../src/lib/units.ts";

const ing = (amount: string, unit: string, item = "thing"): Ingredient => ({ ...parseAmount(amount)!, unit, item, note: "" });

describe("reading amounts", () => {
  it.each([
    ["2", 2, null], ["1 1/2", 1.5, null], ["1½", 1.5, null], ["½", 0.5, null], ["3/4", 0.75, null], [".5", 0.5, null],
    ["1,5", 1.5, null], ["2-3", 2, 3], ["2 – 3", 2, 3], ["1/2 to 3/4", 0.5, 0.75], ["", null, null],
  ])("%s", (raw, amount, amountMax) => expect(parseAmount(raw)).toEqual({ amount, amountMax }));
  it.each(["some", "0", "1/0", "3-2", "1-2-3", "2 cups"])("rejects %s", (raw) => expect(parseAmount(raw)).toBeNull());
  it("survives a round trip through the form", () => {
    for (const raw of ["1 1/2", "2/3", "2-3", "1 1/4-1 3/4", "0.6"]) expect(amountInput(ing(raw, "cup"))).toBe(raw);
  });
});

describe("unit names", () => {
  it.each([["Tablespoons", "TBSP"], ["tbsp.", "TBSP"], ["T", "TBSP"], ["t", "tsp"], ["Cups", "cup"], ["lbs", "lb"], ["fl. oz.", "fl oz"], ["cloves", "cloves"]])(
    "%s is %s", (raw, unit) => expect(canonicalUnit(raw)).toBe(unit));
});

describe("scaling", () => {
  it.each([
    ["1", "tsp", 3, "1 TBSP"],
    ["500", "g", 2, "1 kg"],
    ["1", "kg", 0.5, "500 g"],
    ["1.25", "kg", 2, "2.5 kg"],
    ["2", "TBSP", 2, "¼ cup"],
    ["1/3", "cup", 0.5, "2 TBSP + 2 tsp"],
    ["3/4", "cup", 1.5, "1 cup + 2 TBSP"],
    ["1/2", "tsp", 0.5, "¼ tsp"],
    ["1", "TBSP", 1.5, "1½ TBSP"],
    ["2", "", 1.5, "3"],
    ["1", "", 0.5, "½"],
    ["1", "can", 2, "2 cans"],
    ["2-3", "clove", 2, "4–6 cloves"],
    ["2-3", "TBSP", 2, "¼ cup to ¼ cup + 2 TBSP"],
    ["1", "cup", 1 / 3, "⅓ cup"],
    ["1", "cup", 5 / 4, "1¼ cups"],
  ])("%s %s times %d is %s", (amount, unit, factor, shown) => expect(showAmount(ing(amount, unit), factor)).toBe(shown));

  it("shows the saved amount untouched at the saved portions", () => {
    expect(showAmount(ing("3", "tsp"))).toBe("3 tsp");
    expect(showAmount(ing("1000", "g"))).toBe("1000 g");
  });
  it("leaves 'to taste' alone", () => expect(showAmount(ing("", ""), 3)).toBe(""));
  it("never strays more than an eighth of a teaspoon or 3 percent", () => {
    const size: Record<string, number> = { tsp: 1, TBSP: 3, cup: 48, cups: 48 };
    const glyph: Record<string, number> = { "⅛": 1 / 8, "¼": 1 / 4, "⅓": 1 / 3, "½": 1 / 2, "⅔": 2 / 3, "¾": 3 / 4 };
    const read = (s: string) => s.split(" + ").reduce((sum, p) => {
      const [n, unit] = p.split(" ");
      const g = glyph[n.slice(-1)] ?? 0;
      return sum + (Number(g ? n.slice(0, -1) || 0 : n) + g) * size[unit];
    }, 0);
    for (const unit of ["tsp", "TBSP", "cup"]) for (const amount of ["1/4", "1/3", "1/2", "2/3", "3/4", "1", "1 1/2", "2", "3"]) {
      for (let from = 1; from <= 8; from++) for (let to = 1; to <= 16; to++) {
        const exact = (parseAmount(amount)!.amount! * size[unit] * to) / from;
        const shown = showAmount(ing(amount, unit), to / from);
        expect(Math.abs(read(shown) - exact), `${amount} ${unit} ${from}->${to}: ${shown}, exact ${exact} tsp`).toBeLessThanOrEqual(Math.max(0.126, exact * 0.031));
      }
    }
  });
});

describe("imported amounts", () => {
  it.each([
    ["1", "lb", "meat", "455 g"], ["2.5", "pounds", "meat", "1.14 kg"], ["8", "oz", "meat", "225 g"], ["2", "", "meat", "2"],
    ["15", "ml", "seasoning_or_sauce", "1 TBSP"], ["30", "ml", "seasoning_or_sauce", "2 TBSP"], ["120", "ml", "seasoning_or_sauce", "½ cup"],
    ["5", "ml", "seasoning_or_sauce", "1 tsp"], ["2", "fl oz", "seasoning_or_sauce", "¼ cup"], ["250", "ml", "seasoning_or_sauce", "1 cup"], ["100", "ml", "seasoning_or_sauce", "6½ TBSP"], ["500", "ml", "seasoning_or_sauce", "2 cups"], ["2-3", "ml", "seasoning_or_sauce", "½ tsp"],
    ["10", "g", "seasoning_or_sauce", "10 g"], ["1", "lb", "other", "1 lb"], ["250", "ml", "other", "250 ml"],
  ] as const)("%s %s of %s becomes %s", (amount, unit, kind, shown) => expect(showAmount(convertImported(ing(amount, unit), kind))).toBe(shown));
});

it("offers grams for meat typed in pounds, but not for stock or potatoes", () => {
  expect(showAmount(meatInGrams(ing("1", "lb", "ground beef"))!)).toBe("455 g");
  expect(meatInGrams(ing("1", "lb", "potatoes"))).toBeNull();
  expect(meatInGrams(ing("8", "oz", "chicken stock"))).toBeNull();
  expect(meatInGrams(ing("500", "g", "beef"))).toBeNull();
});
