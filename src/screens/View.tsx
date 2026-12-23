import { useState } from "react";
import type { Kitchen } from "../App.tsx";
import { dishPhoto } from "../lib/images.ts";
import { nutritionFrom } from "../lib/nutrition.ts";
import type { AppError } from "../lib/store.ts";
import type { Recipe } from "../lib/types.ts";
import { showAmount } from "../lib/units.ts";
import { Confirm, Icon, IconButton, PhotoButton, Problem } from "../ui/bits.tsx";
import { NutritionFacts } from "../ui/NutritionFacts.tsx";
import { Dish } from "../ui/Dish.tsx";

function Source({ text }: { text: string }) {
  let host = "";
  try {
    const url = new URL(text);
    if (url.protocol === "https:" || url.protocol === "http:") host = url.hostname.replace(/^www\./, "");
  } catch { /* a book title, not an address */ }
  return <p className="source">From {host ? <a href={text} target="_blank" rel="noreferrer">{host}</a> : text}</p>;
}

export function View({ kitchen, recipe }: { kitchen: Kitchen; recipe: Recipe }) {
  const [portions, setPortions] = useState(recipe.portions);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [estimating, setEstimating] = useState(false);
  const [estimateProblem, setEstimateProblem] = useState({ message: "", detail: "" });
  const url = kitchen.photoUrl(recipe);
  const factor = portions / recipe.portions;

  const addPhoto = async ([file]: File[]) => {
    setBusy(true);
    setProblem("");
    try {
      await kitchen.save(recipe, recipe, { type: "replace", blob: await dishPhoto(file) });
    } catch (e) {
      setProblem((e as Error).message);
    }
    setBusy(false);
  };

  const estimate = async () => {
    setEstimating(true);
    setEstimateProblem({ message: "", detail: "" });
    try {
      const nutrition = nutritionFrom(await kitchen.store.estimateNutrition(recipe.ingredients), recipe.portions);
      await kitchen.save(recipe, { ...recipe, nutrition }, { type: "keep" });
    } catch (e) {
      const error = e as AppError;
      setEstimateProblem({ message: error.message, detail: error.detail ?? "" });
    }
    setEstimating(false);
  };

  return (
    <main className="page recipe">
      <nav className="top">
        <a className="back" href="#"><Icon name="back" />Recipes</a>
        <a className="button" href={`#edit-${recipe.id}`}>Edit</a>
      </nav>
      <div className="hero">
        {url ? <img src={url} alt={recipe.name} /> : <Dish seed={recipe.id} />}
        {!recipe.photoPath && (
          <div className="hero-actions">
            <PhotoButton camera disabled={busy} onPick={addPhoto}>{busy ? "Saving photo…" : "Take a photo"}</PhotoButton>
            {!busy && <PhotoButton onPick={addPhoto}>Choose one</PhotoButton>}
          </div>
        )}
      </div>
      <div className="intro">
        <h1>{recipe.name}</h1>
        {recipe.foodTypes.length + recipe.mealTags.length > 0 && <p className="tags">{[...recipe.foodTypes, ...recipe.mealTags].join(", ")}</p>}
        <Problem>{problem}</Problem>
      </div>
      <section className="ingredients" aria-labelledby="ingredients">
        <h2 id="ingredients">Ingredients</h2>
        <div className="portions" role="group" aria-label="Portions">
          <IconButton name="minus" label="Fewer portions" disabled={portions <= 1} onClick={() => setPortions(portions - 1)} />
          <output aria-live="polite">{portions} {portions === 1 ? "portion" : "portions"}</output>
          <IconButton name="plus" label="More portions" disabled={portions >= 999} onClick={() => setPortions(portions + 1)} />
          {portions !== recipe.portions && <button type="button" className="link" onClick={() => setPortions(recipe.portions)}>Back to {recipe.portions}</button>}
        </div>
        <ul>
          {recipe.ingredients.map((ing, i) => (
            <li key={i}>
              <b>{showAmount(ing, factor)}</b>
              <span>{ing.item}{ing.note && <small>{ing.note}</small>}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="steps" aria-labelledby="steps">
        <h2 id="steps">Steps</h2>
        <ol>{recipe.steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
        {portions !== recipe.portions && <p className="quiet">Amounts and times written inside the steps are for {recipe.portions} portions.</p>}
        <div className="nutrition">
          <h2>Nutrition per portion</h2>
          {recipe.nutrition ? <NutritionFacts nutrition={recipe.nutrition} /> : <p className="quiet">Not added yet.</p>}
          {(!recipe.nutrition || recipe.nutrition.outdated) && (
            <button type="button" className="button" disabled={estimating || busy} onClick={() => void estimate()}>
              {estimating ? "Estimating…" : recipe.nutrition ? "Estimate again" : "Estimate from the ingredients"}
            </button>
          )}
          <Problem>{estimateProblem.message}</Problem>
          {estimateProblem.detail && <small className="detail">{estimateProblem.detail}</small>}
        </div>
        {recipe.source && <Source text={recipe.source} />}
        <button type="button" className="link danger" onClick={() => setAsking(true)}>Delete this recipe</button>
      </section>
      {asking && (
        <Confirm
          title={`Delete ${recipe.name}?`}
          action="Delete recipe"
          keep="Keep it"
          busy={busy}
          onCancel={() => setAsking(false)}
          onConfirm={async () => {
            setBusy(true);
            try {
              await kitchen.remove(recipe);
              location.replace("#");
            } catch (e) {
              setProblem((e as Error).message);
              setAsking(false);
              setBusy(false);
              scrollTo(0, 0);
            }
          }}
        >
          <p>The recipe and its photo will be gone for both of you. This can't be undone.</p>
        </Confirm>
      )}
    </main>
  );
}
