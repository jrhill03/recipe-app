import { useState } from "react";
import type { Kitchen } from "../App.tsx";
import { allTags, searchRecipes, type Search } from "../lib/search.ts";
import { DEFAULT_MEALS } from "../lib/types.ts";
import { Chip, Icon } from "../ui/bits.tsx";
import { Dish } from "../ui/Dish.tsx";

const toggle = (list: string[], tag: string) => (list.includes(tag) ? list.filter((t) => t !== tag) : [...list, tag]);

export function Home({ kitchen, search, onSearch }: { kitchen: Kitchen; search: Search; onSearch: (s: Search) => void }) {
  const { recipes, photoUrl } = kitchen;
  const [ingredient, setIngredient] = useState("");
  const [open, setOpen] = useState(search.ingredients.length + search.foodTypes.length > 0);
  const matches = searchRecipes(recipes, search);
  const searching = Boolean(search.name.trim() || search.foodTypes.length || search.mealTags.length || search.ingredients.length);
  const foodTypes = allTags([], recipes.map((r) => r.foodTypes)).sort((a, b) => a.localeCompare(b));
  const extra = search.ingredients.length + search.foodTypes.length;

  const addIngredients = () => {
    const terms = ingredient.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
    onSearch({ ...search, ingredients: [...new Set([...search.ingredients, ...terms])] });
    setIngredient("");
  };

  return (
    <>
      <header className="masthead">
        <div className="masthead-row">
          <h1>Our recipes</h1>
          <a className="icon-button" href="#account" aria-label="Your account"><Icon name="person" /></a>
        </div>
        <div className="search-row">
          <label className="search">
            <Icon name="search" />
            <input type="search" aria-label="Search by name" placeholder="Search by name" value={search.name} onChange={(e) => onSearch({ ...search, name: e.target.value })} />
          </label>
          <button type="button" className="button" aria-expanded={open} aria-controls="filters" onClick={() => setOpen(!open)}>
            Filters{extra > 0 && ` (${extra})`}
          </button>
        </div>
        <div className="chips scroller" role="group" aria-label="Meal">
          {allTags(DEFAULT_MEALS, recipes.map((r) => r.mealTags)).map((tag) => (
            <Chip key={tag} on={search.mealTags.includes(tag)} onClick={() => onSearch({ ...search, mealTags: toggle(search.mealTags, tag) })}>{tag}</Chip>
          ))}
        </div>
        {open && (
          <div id="filters">
            {foodTypes.length > 0 && (
              <div role="group" aria-labelledby="by-food">
                <h2 id="by-food">Food type</h2>
                <div className="chips">
                  {foodTypes.map((tag) => (
                    <Chip key={tag} on={search.foodTypes.includes(tag)} onClick={() => onSearch({ ...search, foodTypes: toggle(search.foodTypes, tag) })}>{tag}</Chip>
                  ))}
                </div>
              </div>
            )}
            <form onSubmit={(e) => { e.preventDefault(); addIngredients(); }}>
              <h2 id="by-ingredient">Ingredients you want to use</h2>
              <div className="search-row">
                <input aria-labelledby="by-ingredient" placeholder="Chicken, lime" enterKeyHint="search" autoCapitalize="none" value={ingredient} onChange={(e) => setIngredient(e.target.value)} />
                <button className="button" disabled={!ingredient.trim()}>Add</button>
              </div>
              {search.ingredients.length > 0 && (
                <div className="chips">
                  {search.ingredients.map((term) => (
                    <button key={term} type="button" className="chip" aria-pressed="true" aria-label={`Remove ${term}`} onClick={() => onSearch({ ...search, ingredients: search.ingredients.filter((t) => t !== term) })}>
                      {term}<Icon name="close" />
                    </button>
                  ))}
                </div>
              )}
            </form>
          </div>
        )}
      </header>

      <main className="shelf">
        {searching && (
          <p className="found" role="status">
            {matches.length === 1 ? "1 recipe" : `${matches.length} recipes`}
            <button type="button" className="link" onClick={() => onSearch({ name: "", foodTypes: [], mealTags: [], ingredients: [] })}>Clear search</button>
          </p>
        )}
        {matches.length > 0 ? (
          <ul className="cards">
            {matches.map(({ recipe, found }) => {
              const url = photoUrl(recipe);
              return (
                <li key={recipe.id}>
                  <a href={`#recipe-${recipe.id}`}>
                    <div className="picture">{url ? <img src={url} alt="" loading="lazy" /> : <Dish seed={recipe.id} />}</div>
                    <h2>{recipe.name}</h2>
                    {search.ingredients.length > 0
                      ? <p>Has {found.join(", ")}{found.length < search.ingredients.length && ` (${found.length} of ${search.ingredients.length})`}</p>
                      : <p>{[...recipe.foodTypes, ...recipe.mealTags].join(", ")}</p>}
                  </a>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="empty">
            {recipes.length === 0
              ? <><h2>Add your first recipe</h2><p>Scan a page from a cookbook, bring one in from a website, or type it in.</p></>
              : <><h2>No recipes fit</h2><p>Try fewer filters or a shorter name.</p></>}
          </div>
        )}
      </main>
      <a className="button primary add" href="#add"><Icon name="plus" />Add recipe</a>
    </>
  );
}
