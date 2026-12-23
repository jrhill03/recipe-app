import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Kitchen } from "../App.tsx";
import { clearDraft, loadDraft, saveDraft, type Draft } from "../lib/draft.ts";
import { bookPage, dishPhoto, toBase64 } from "../lib/images.ts";
import { fieldsFrom, NO_FIELDS, NUTRIENTS, nutritionFrom, readFields, SOURCE_TEXT, type NutritionFields } from "../lib/nutrition.ts";
import { allTags } from "../lib/search.ts";
import type { AppError } from "../lib/store.ts";
import { DEFAULT_FOOD_TYPES, DEFAULT_MEALS, type Ingredient, type Nutrition, type PhotoChange, type Recipe, type RecipeContent } from "../lib/types.ts";
import { amountInput, canonicalUnit, meatInGrams, parseAmount, showAmount, UNIT_CHOICES } from "../lib/units.ts";
import { Chip, Confirm, Icon, IconButton, PhotoButton, Problem } from "../ui/bits.tsx";

interface Row {
  key: number;
  amount: string;
  unit: string;
  item: string;
  note: string;
  written: string | null;
  typingUnit?: boolean;
}
interface Step {
  key: number;
  text: string;
}

let nextKey = 1;
const blankRow = (): Row => ({ key: nextKey++, amount: "", unit: "", item: "", note: "", written: null });
const blankStep = (): Step => ({ key: nextKey++, text: "" });

const toRow = (ing: Ingredient, written: string | null = null): Row => ({ ...ing, key: nextKey++, amount: amountInput(ing), written });

function toIngredient(row: Row): Ingredient {
  const { amount, amountMax } = parseAmount(row.amount) ?? { amount: null, amountMax: null };
  return { amount, amountMax, unit: canonicalUnit(row.unit), item: row.item.trim(), note: row.note.trim() };
}

const BLANK: RecipeContent = { name: "", foodTypes: [], mealTags: [], portions: 4, ingredients: [], steps: [], source: "", nutrition: null };

function moveUp<T>(list: T[], i: number): T[] {
  const copy = [...list];
  [copy[i - 1], copy[i]] = [copy[i], copy[i - 1]];
  return copy;
}

function TagPicker({ label, tags, chosen, onChange }: { label: string; tags: string[]; chosen: string[]; onChange: (tags: string[]) => void }) {
  const [own, setOwn] = useState("");
  const add = () => {
    const name = own.trim();
    if (!name) return;
    const known = [...tags, ...chosen].find((t) => t.toLowerCase() === name.toLowerCase()) ?? name;
    if (!chosen.includes(known)) onChange([...chosen, known]);
    setOwn("");
  };
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="chips">
        {allTags(tags, [chosen]).map((tag) => (
          <Chip key={tag} on={chosen.includes(tag)} onClick={() => onChange(chosen.includes(tag) ? chosen.filter((t) => t !== tag) : [...chosen, tag])}>{tag}</Chip>
        ))}
      </div>
      <div className="own-tag">
        <input aria-label={`Your own ${label.toLowerCase()}`} placeholder="Add your own" value={own} onChange={(e) => setOwn(e.target.value)} onBlur={add} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
        <button type="button" className="button" disabled={!own.trim()} onClick={add}>Add</button>
      </div>
    </fieldset>
  );
}

export function Editor({ kitchen, recipe }: { kitchen: Kitchen; recipe: Recipe | null }) {
  const id = recipe?.id ?? "new";
  const [restored] = useState<Draft | null>(() => loadDraft(id));
  const [start] = useState<RecipeContent>(() => restored?.content ?? recipe ?? BLANK);

  const [name, setName] = useState(start.name);
  const [foodTypes, setFoodTypes] = useState(start.foodTypes);
  const [mealTags, setMealTags] = useState(start.mealTags);
  const [portions, setPortions] = useState(String(start.portions));
  const [rows, setRows] = useState(() => (start.ingredients.length ? start.ingredients.map((ing, i) => toRow(ing, restored?.written?.[i])) : [blankRow(), blankRow(), blankRow()]));
  const [steps, setSteps] = useState(() => (start.steps.length ? start.steps.map((text) => ({ key: nextKey++, text })) : [blankStep()]));
  const [source, setSource] = useState(start.source);
  const [facts, setFacts] = useState<NutritionFields | null>(() => (start.nutrition ? fieldsFrom(start.nutrition) : null));
  const [working, setWorking] = useState<"" | "estimate" | "label">("");
  const [factsProblem, setFactsProblem] = useState({ message: "", detail: "" });
  const [photo, setPhoto] = useState<PhotoChange>({ type: "keep" });
  const [preview, setPreview] = useState("");

  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [conflict, setConflict] = useState(false);
  const focusKey = useRef(0);

  // An estimate only fits the ingredients and portions it was made from.
  const basis = JSON.stringify([Number(portions), rows.map(toIngredient).filter((i) => i.item).map((i) => [i.amount, i.amountMax, i.unit, i.item])]);
  const [estimatedFrom, setEstimatedFrom] = useState(basis);
  const readFacts = (): Nutrition | null => {
    const values = facts && readFields(facts.text);
    if (!facts || !values) return null;
    return { source: facts.source, outdated: facts.source === "estimate" && (facts.outdated || basis !== estimatedFrom), values };
  };
  const nutrition = readFacts();

  // Keep the unsaved recipe in the browser as it is typed.
  const content: RecipeContent = {
    name,
    foodTypes,
    mealTags,
    portions: Number(portions) || start.portions,
    ingredients: rows.map(toIngredient),
    steps: steps.map((s) => s.text),
    source,
    nutrition,
  };
  const snapshot = JSON.stringify(content);
  const [first] = useState(snapshot);
  const changed = snapshot !== first || photo.type !== "keep";
  const closed = useRef(false);
  useEffect(() => {
    if (snapshot === first || closed.current) return;
    saveDraft(id, { content: JSON.parse(snapshot) as RecipeContent, notes: restored?.notes, imported: restored?.imported, written: rows.map((r) => r.written) });
  }, [snapshot]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (photo.type !== "replace") return setPreview("");
    const url = URL.createObjectURL(photo.blob);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const leave = (to: string) => {
    closed.current = true;
    clearDraft(id);
    location.replace(to);
  };
  const home = recipe ? `#recipe-${recipe.id}` : "#";

  const save = async (existing: Recipe | null) => {
    const kept = rows.filter((r) => r.amount.trim() || r.item.trim() || r.note.trim());
    const wrong: string[] = [];
    if (!name.trim()) wrong.push("Give the recipe a name.");
    const count = Number(portions);
    if (!Number.isInteger(count) || count < 1 || count > 999) wrong.push("Portions must be a whole number from 1 to 999.");
    if (!kept.length) wrong.push("Add at least one ingredient.");
    if (kept.some((r) => !r.item.trim())) wrong.push("Every ingredient needs a name. One row has only an amount or note.");
    for (const r of kept) if (!parseAmount(r.amount)) wrong.push(`"${r.amount}" isn't an amount the app can adjust. Use something like 2, 1 1/2 or 2-3, and put words in the note.`);
    const cooked = steps.map((s) => s.text.trim()).filter(Boolean);
    if (!cooked.length) wrong.push("Add at least one cooking step.");
    for (const { key, label } of NUTRIENTS) {
      if (facts?.text[key].trim() && readFields({ ...NO_FIELDS, [key]: facts.text[key] }) === null) wrong.push(`${label} must be a number, or empty.`);
    }
    setProblems(wrong);
    setConflict(false);
    if (wrong.length) return;

    setBusy(true);
    try {
      const saved = await kitchen.save(existing, { name: name.trim(), foodTypes, mealTags, portions: count, ingredients: kept.map(toIngredient), steps: cooked, source: source.trim(), nutrition }, photo);
      leave(`#recipe-${saved.id}`);
    } catch (e) {
      const error = e as AppError;
      setProblems([error.message]);
      setConflict(error.code === "conflict");
      setBusy(false);
    }
  };

  const saveOverNewer = async () => {
    setBusy(true);
    try {
      const latest = (await kitchen.refresh()).find((r) => r.id === id) ?? null;
      await save(latest);
    } catch (e) {
      setProblems([(e as Error).message]);
      setBusy(false);
    }
  };

  const findFacts = async (how: "estimate" | "label", photo?: File) => {
    const ingredients = rows.map(toIngredient).filter((i) => i.item);
    const count = Number(portions);
    setFactsProblem({ message: "", detail: "" });
    if (how === "estimate" && (!ingredients.length || !Number.isInteger(count) || count < 1)) {
      return setFactsProblem({ message: "Fill in the ingredients and the number of portions first.", detail: "" });
    }
    setWorking(how);
    try {
      const found = photo ? await kitchen.store.readLabel(await toBase64(await bookPage(photo))) : await kitchen.store.estimateNutrition(ingredients);
      setFacts(fieldsFrom(nutritionFrom(found, count)));
      setEstimatedFrom(basis);
    } catch (e) {
      const error = e as AppError;
      setFactsProblem({ message: error.message, detail: error.detail ?? "" });
    }
    setWorking("");
  };

  const setRow = (key: number, change: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...change } : r)));
  const addRow = (after = rows.length - 1) => {
    const row = blankRow();
    focusKey.current = row.key;
    setRows([...rows.slice(0, after + 1), row, ...rows.slice(after + 1)]);
  };
  const addStep = () => {
    const step = blankStep();
    focusKey.current = step.key;
    setSteps([...steps, step]);
  };
  const focusNew = (key: number) => (el: HTMLElement | null) => {
    if (el && focusKey.current === key) {
      focusKey.current = 0;
      el.focus();
    }
  };
  const enterAdds = (i: number) => (e: KeyboardEvent) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    addRow(i);
  };

  const photoUrl = preview || (photo.type === "keep" && recipe ? kitchen.photoUrl(recipe) : undefined);
  const hasPhoto = photo.type === "replace" || (photo.type === "keep" && Boolean(recipe?.photoPath));
  const pickPhoto = async ([file]: File[]) => {
    try {
      setPhoto({ type: "replace", blob: await dishPhoto(file) });
      setProblems([]);
    } catch (e) {
      setProblems([(e as Error).message]);
    }
  };

  return (
    <main className="page editor">
      <nav className="top">
        <button type="button" className="back" onClick={() => (changed || restored ? setAsking(true) : leave(home))}><Icon name="close" />Cancel</button>
      </nav>
      <h1>{recipe ? "Edit recipe" : restored?.imported ? "Check the recipe" : "New recipe"}</h1>
      {restored?.imported ? (
        <div className="notice">
          <p>Compare this with the original before you save it. Amounts that were converted show what was written.</p>
          {restored.notes && restored.notes.length > 0 && <ul>{restored.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
        </div>
      ) : restored && <p className="notice">Your unsaved changes were brought back. If you had picked a new photo, add it again.</p>}

      <form onSubmit={(e) => { e.preventDefault(); void save(recipe); }}>
        <label className="field">
          Name
          <input value={name} maxLength={200} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} />
        </label>

        <fieldset>
          <legend>Photo of the finished dish</legend>
          {photoUrl && <img className="photo-preview" src={photoUrl} alt="The finished dish" />}
          <div className="actions">
            <PhotoButton camera onPick={pickPhoto}>{hasPhoto ? "Take a new one" : "Take a photo"}</PhotoButton>
            <PhotoButton onPick={pickPhoto}>Choose one</PhotoButton>
            {hasPhoto && <button type="button" className="link danger" onClick={() => setPhoto(recipe?.photoPath ? { type: "remove" } : { type: "keep" })}>Remove photo</button>}
          </div>
        </fieldset>

        <TagPicker label="Food type" tags={allTags(DEFAULT_FOOD_TYPES, kitchen.recipes.map((r) => r.foodTypes))} chosen={foodTypes} onChange={setFoodTypes} />
        <TagPicker label="Meal" tags={allTags(DEFAULT_MEALS, kitchen.recipes.map((r) => r.mealTags))} chosen={mealTags} onChange={setMealTags} />

        <label className="field short">
          Portions
          <input inputMode="numeric" value={portions} onChange={(e) => setPortions(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} />
        </label>

        <fieldset>
          <legend>Ingredients</legend>
          <ol className="rows">
            {rows.map((row, i) => {
              const grams = meatInGrams(toIngredient(row));
              const label = row.item.trim() || `ingredient ${i + 1}`;
              const bad = row.amount.trim() !== "" && !parseAmount(row.amount);
              return (
                <li key={row.key}>
                  <input className="amount" aria-label={`Amount of ${label}`} placeholder="Amount" inputMode="text" aria-invalid={bad} value={row.amount} ref={focusNew(row.key)} onChange={(e) => setRow(row.key, { amount: e.target.value, written: null })} onKeyDown={enterAdds(i)} />
                  {row.typingUnit ? (
                    <input className="unit" aria-label={`Unit for ${label}`} placeholder="Unit" autoFocus value={row.unit} onChange={(e) => setRow(row.key, { unit: e.target.value, written: null })} onKeyDown={enterAdds(i)} onBlur={() => setRow(row.key, { typingUnit: false, unit: canonicalUnit(row.unit) })} />
                  ) : (
                    <select className="unit" aria-label={`Unit for ${label}`} value={row.unit} onChange={(e) => (e.target.value === "other" ? setRow(row.key, { typingUnit: true, unit: "" }) : setRow(row.key, { unit: e.target.value, written: null }))}>
                      <option value="">No unit</option>
                      {[...new Set([...UNIT_CHOICES, row.unit])].filter(Boolean).map((u) => <option key={u}>{u}</option>)}
                      <option value="other">Other…</option>
                    </select>
                  )}
                  <div className="row-buttons">
                    <IconButton name="up" label={`Move ${label} up`} disabled={i === 0} onClick={() => setRows(moveUp(rows, i))} />
                    <IconButton name="close" label={`Remove ${label}`} onClick={() => setRows(rows.filter((r) => r !== row))} />
                  </div>
                  <input className="item" aria-label={`Ingredient ${i + 1}`} placeholder="Ingredient" autoCapitalize="none" value={row.item} onChange={(e) => setRow(row.key, { item: e.target.value })} onKeyDown={enterAdds(i)} />
                  <input className="note" aria-label={`Note for ${label}`} placeholder="Note, such as chopped" autoCapitalize="none" value={row.note} onChange={(e) => setRow(row.key, { note: e.target.value })} onKeyDown={enterAdds(i)} />
                  {row.written && <small>Written as {row.written}</small>}
                  {bad && <small className="problem">Use a number, such as 2, 1 1/2 or 2-3.</small>}
                  {grams && <button type="button" className="link" onClick={() => setRow(row.key, { amount: amountInput(grams), unit: grams.unit, written: showAmount(toIngredient(row)) })}>Change to {showAmount(grams)}</button>}
                </li>
              );
            })}
          </ol>
          <button type="button" className="button" onClick={() => addRow()}><Icon name="plus" />Add ingredient</button>
        </fieldset>

        <fieldset>
          <legend>Cooking steps</legend>
          <ol className="rows step-rows">
            {steps.map((step, i) => (
              <li key={step.key}>
                <textarea aria-label={`Step ${i + 1}`} placeholder={`Step ${i + 1}`} rows={2} value={step.text} ref={focusNew(step.key)} onChange={(e) => setSteps(steps.map((s) => (s === step ? { ...s, text: e.target.value } : s)))} />
                <div className="row-buttons">
                  <IconButton name="up" label={`Move step ${i + 1} up`} disabled={i === 0} onClick={() => setSteps(moveUp(steps, i))} />
                  <IconButton name="close" label={`Remove step ${i + 1}`} onClick={() => setSteps(steps.filter((s) => s !== step))} />
                </div>
              </li>
            ))}
          </ol>
          <button type="button" className="button" onClick={addStep}><Icon name="plus" />Add step</button>
        </fieldset>

        <fieldset className="facts">
          <legend>Nutrition per portion</legend>
          {facts ? (
            <>
              <p className={nutrition?.outdated ? "problem" : "quiet"}>{nutrition?.outdated ? "The ingredients or portions changed after this estimate." : SOURCE_TEXT[facts.source]}</p>
              <div className="fact-fields">
                {NUTRIENTS.map(({ key, label, unit }) => (
                  <label className="field" key={key}>
                    <span>{label} <small>{unit}</small></span>
                    <input
                      inputMode="decimal"
                      disabled={Boolean(working)}
                      value={facts.text[key]}
                      onChange={(e) => setFacts({ ...facts, source: facts.source === "printed" ? "printed" : "typed", text: { ...facts.text, [key]: e.target.value } })}
                      onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                    />
                  </label>
                ))}
              </div>
            </>
          ) : <p className="quiet">Optional. Estimate it from the ingredients above, or take a photo of printed nutrition facts.</p>}
          <div className="actions">
            <button type="button" className="button" disabled={Boolean(working)} onClick={() => void findFacts("estimate")}>{working === "estimate" ? "Estimating…" : facts ? "Estimate again" : "Estimate it"}</button>
            <PhotoButton camera disabled={Boolean(working)} onPick={([file]) => void findFacts("label", file)}>{working === "label" ? "Reading…" : "Scan facts"}</PhotoButton>
            {facts
              ? <button type="button" className="link danger" disabled={Boolean(working)} onClick={() => setFacts(null)}>Remove</button>
              : <button type="button" className="link" disabled={Boolean(working)} onClick={() => setFacts({ source: "typed", outdated: false, text: NO_FIELDS })}>Type it in</button>}
          </div>
          <Problem>{factsProblem.message}</Problem>
          {factsProblem.detail && <small className="detail">{factsProblem.detail}</small>}
        </fieldset>

        <label className="field">
          Where it's from
          <input placeholder="Book and page, or web address" value={source} onChange={(e) => setSource(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} />
        </label>

        <div className="save-bar">
          {problems.length > 0 && <div className="problem" role="alert">{problems.map((p) => <p key={p}>{p}</p>)}</div>}
          {conflict && <button type="button" className="button wide" disabled={busy} onClick={() => void saveOverNewer()}>Save my version anyway</button>}
          <button className="button primary wide" disabled={busy || Boolean(working)}>{busy ? "Saving…" : "Save recipe"}</button>
        </div>
      </form>

      {asking && (
        <Confirm title={recipe ? "Discard your changes?" : "Discard this recipe?"} action="Discard" keep="Keep editing" onCancel={() => setAsking(false)} onConfirm={() => leave(home)}>
          <p>{recipe ? "The saved recipe stays as it was." : "It hasn't been saved."}</p>
        </Confirm>
      )}
    </main>
  );
}
