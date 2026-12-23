import { useCallback, useEffect, useRef, useState } from "react";
import type { Search } from "./lib/search.ts";
import type { Session, Store } from "./lib/store.ts";
import type { PhotoChange, Recipe, RecipeContent } from "./lib/types.ts";
import { Account } from "./screens/Account.tsx";
import { Add } from "./screens/Add.tsx";
import { Editor } from "./screens/Editor.tsx";
import { Home } from "./screens/Home.tsx";
import { SignIn } from "./screens/SignIn.tsx";
import { View } from "./screens/View.tsx";

export interface Kitchen {
  store: Store;
  sample: boolean;
  recipes: Recipe[];
  photoUrl: (recipe: Recipe) => string | undefined;
  refresh: () => Promise<Recipe[]>;
  save: (existing: Recipe | null, content: RecipeContent, photo: PhotoChange) => Promise<Recipe>;
  remove: (recipe: Recipe) => Promise<void>;
}

const EMPTY: Search = { name: "", foodTypes: [], mealTags: [], ingredients: [] };
const STALE = 60_000;

const useHash = () => {
  const [hash, setHash] = useState(location.hash.slice(1));
  useEffect(() => {
    const update = () => setHash(location.hash.slice(1));
    addEventListener("hashchange", update);
    return () => removeEventListener("hashchange", update);
  }, []);
  return hash;
};

export function App({ store, sample }: { store: Store; sample: boolean }) {
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => store.watchSession(setSession), [store]);

  if (!session) return <p className="page quiet" role="status">Opening your recipes…</p>;
  if (session.state === "signed-out") return <SignIn store={store} />;
  if (session.state === "not-member") {
    return (
      <main className="page narrow">
        <h1>This account isn't on the list</h1>
        <p>You're signed in as {session.email}, but that email hasn't been added to the app's members. Ask the person who set up the app to add it, then sign in again.</p>
        <button className="button" onClick={() => void store.signOut()}>Sign out</button>
      </main>
    );
  }
  return <SignedIn key={session.email} store={store} sample={sample} email={session.email} />;
}

function SignedIn({ store, sample, email }: { store: Store; sample: boolean; email: string }) {
  const hash = useHash();
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState("");
  const [search, setSearch] = useState(EMPTY);
  const loadedAt = useRef(0);
  const homeScroll = useRef(0);

  const addUrls = useCallback(async (list: Recipe[]) => {
    const paths = list.flatMap((r) => r.photoPath ?? []);
    if (!paths.length) return;
    const found = await store.photoUrls(paths).catch(() => ({})); // recipes are still useful without photos
    setUrls((old) => ({ ...old, ...found }));
  }, [store]);

  const refresh = useCallback(async () => {
    loadedAt.current = Date.now();
    try {
      const list = await store.list();
      setRecipes(list);
      setProblem("");
      void addUrls(list);
      return list;
    } catch (e) {
      loadedAt.current = 0;
      setProblem((e as Error).message);
      throw e;
    }
  }, [store, addUrls]);

  useEffect(() => {
    const load = () => {
      if (document.visibilityState === "visible" && Date.now() - loadedAt.current > STALE) refresh().catch(() => {});
    };
    load();
    document.addEventListener("visibilitychange", load);
    return () => document.removeEventListener("visibilitychange", load);
  }, [refresh]);

  // Each screen opens at the top, except the list, which reopens where it was left.
  const atHome = hash === "";
  useEffect(() => {
    scrollTo(0, atHome ? homeScroll.current : 0);
    if (!atHome) return;
    const remember = () => { homeScroll.current = scrollY; };
    addEventListener("scroll", remember, { passive: true });
    return () => removeEventListener("scroll", remember);
  }, [hash, atHome]);

  if (!recipes) {
    return problem ? (
      <main className="page narrow">
        <h1>Your recipes didn't load</h1>
        <p>{problem}</p>
        <button className="button primary" onClick={() => { setProblem(""); refresh().catch(() => {}); }}>Try again</button>
      </main>
    ) : <p className="page quiet" role="status">Opening your recipes…</p>;
  }

  const kitchen: Kitchen = {
    store,
    sample,
    recipes,
    photoUrl: (r) => (r.photoPath ? urls[r.photoPath] : undefined),
    refresh,
    async save(existing, content, photo) {
      const saved = await store.save(existing, content, photo);
      setRecipes((list) => [...(list ?? []).filter((r) => r.id !== saved.id), saved]);
      void addUrls([saved]);
      return saved;
    },
    async remove(recipe) {
      await store.remove(recipe);
      setRecipes((list) => (list ?? []).filter((r) => r.id !== recipe.id));
    },
  };

  const [screen, id] = [hash.split("-")[0], hash.slice(hash.indexOf("-") + 1)];
  const recipe = recipes.find((r) => r.id === id);
  let body;
  if (screen === "add") body = <Add kitchen={kitchen} />;
  else if (screen === "new") body = <Editor key="new" kitchen={kitchen} recipe={null} />;
  else if (screen === "account") body = <Account store={store} email={email} sample={sample} />;
  else if (screen === "recipe" && recipe) body = <View key={id} kitchen={kitchen} recipe={recipe} />;
  else if (screen === "edit" && recipe) body = <Editor key={id} kitchen={kitchen} recipe={recipe} />;
  else if (screen === "recipe" || screen === "edit") {
    body = (
      <main className="page narrow">
        <h1>That recipe isn't here</h1>
        <p>It may have been deleted.</p>
        <a className="button" href="#">See all recipes</a>
      </main>
    );
  } else body = <Home kitchen={kitchen} search={search} onSearch={setSearch} />;

  return (
    <>
      {sample && <p className="sample-note">Sample version with made-up recipes. Anything you add disappears when you reload.</p>}
      {problem && <p className="sample-note" role="status">{problem}</p>}
      {body}
    </>
  );
}
