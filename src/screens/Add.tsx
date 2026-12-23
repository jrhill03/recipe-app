import { useEffect, useState } from "react";
import type { Kitchen } from "../App.tsx";
import { clearDraft, loadDraft, saveDraft } from "../lib/draft.ts";
import { bookPage, toBase64 } from "../lib/images.ts";
import { draftFromImport } from "../lib/imported.ts";
import type { AppError } from "../lib/store.ts";
import type { ImportRequest } from "../lib/types.ts";
import { Icon, IconButton, PhotoButton, Problem } from "../ui/bits.tsx";

const MAX_PAGES = 6;
const NO_PROBLEM = { where: "", message: "", detail: "" };

interface Page {
  blob: Blob;
  url: string;
}

export function Add({ kitchen }: { kitchen: Kitchen }) {
  const [pages, setPages] = useState<Page[]>([]);
  const [address, setAddress] = useState("");
  const [text, setText] = useState("");
  const [pasting, setPasting] = useState(false);
  const [busy, setBusy] = useState<"" | "scan" | "site" | "text">("");
  const [problem, setProblem] = useState(NO_PROBLEM);
  const [unfinished, setUnfinished] = useState(() => loadDraft("new"));

  useEffect(() => () => pages.forEach((p) => URL.revokeObjectURL(p.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (where: "scan" | "site" | "text", request: () => Promise<ImportRequest>) => {
    setBusy(where);
    setProblem(NO_PROBLEM);
    try {
      const draft = draftFromImport(await kitchen.store.importRecipe(await request()));
      if (where === "text" && address.trim() && !draft.content.source) draft.content.source = address.trim();
      // Leaving this screen while it was reading means the result is no longer wanted.
      if (location.hash !== "#add") return;
      saveDraft("new", draft);
      location.replace("#new");
    } catch (e) {
      const error = e as AppError;
      setProblem({ where: error.code === "unreadable" ? "text" : where, message: error.message, detail: error.detail ?? "" });
      if (error.code === "unreadable") setPasting(true);
      setBusy("");
    }
  };

  const addPages = async (files: File[]) => {
    setProblem(NO_PROBLEM);
    try {
      const room = files.slice(0, MAX_PAGES - pages.length);
      const added: Page[] = [];
      for (const file of room) {
        const blob = await bookPage(file);
        added.push({ blob, url: URL.createObjectURL(blob) });
      }
      setPages((old) => [...old, ...added]);
      if (room.length < files.length) setProblem({ where: "scan", message: `A recipe can have up to ${MAX_PAGES} pages, so the extra photos were left out.`, detail: "" });
    } catch (e) {
      setProblem({ where: "scan", message: (e as Error).message, detail: "" });
    }
  };

  const problemFor = (where: string) => problem.where === where && (
    <>
      <Problem>{problem.message}</Problem>
      {problem.detail && <small className="detail">{problem.detail}</small>}
    </>
  );
  const full = pages.length >= MAX_PAGES;

  return (
    <main className="page narrow">
      <nav className="top"><a className="back" href="#"><Icon name="back" />Recipes</a></nav>
      <h1>Add a recipe</h1>
      {unfinished && (
        <div className="notice">
          <p>You have an unfinished recipe{unfinished.content.name && `, ${unfinished.content.name}`}. Starting another import replaces it.</p>
          <div className="actions">
            <a className="button" href="#new">Continue it</a>
            <button type="button" className="link" onClick={() => { clearDraft("new"); setUnfinished(null); }}>Discard it</button>
          </div>
        </div>
      )}
      {kitchen.sample && <p className="notice">Reading isn't connected in this sample version. Any photo, address or text brings back the same example recipe, so you can see how checking it works.</p>}

      <section className="way scan">
        <h2>From a cookbook</h2>
        <p>Take a photo of the page. If the recipe runs over, add each page in order.</p>
        {pages.length > 0 && (
          <ol className="pages">
            {pages.map((page, i) => (
              <li key={page.url}>
                <img src={page.url} alt={`Page ${i + 1}`} />
                {!busy && <IconButton name="close" label={`Remove page ${i + 1}`} onClick={() => { URL.revokeObjectURL(page.url); setPages(pages.filter((p) => p !== page)); }} />}
              </li>
            ))}
          </ol>
        )}
        <div className="actions">
          <PhotoButton camera className={pages.length ? "" : "primary"} disabled={Boolean(busy) || full} onPick={addPages}>{pages.length ? "Add a page" : "Take a photo"}</PhotoButton>
          <PhotoButton multiple disabled={Boolean(busy) || full} onPick={addPages}>Choose photos</PhotoButton>
        </div>
        {pages.length > 0 && (
          <button
            type="button"
            className="button primary wide"
            disabled={Boolean(busy)}
            onClick={() => void run("scan", async () => ({ images: await Promise.all(pages.map((p) => toBase64(p.blob))) }))}
          >
            {busy === "scan" ? "Reading the recipe…" : "Read this recipe"}
          </button>
        )}
        {problemFor("scan")}
        <small>Google reads these photos and may use them to improve its products, so include only the recipe. The photos aren't kept in this app.</small>
      </section>

      <section className="way">
        <h2>From a website</h2>
        <form onSubmit={(e) => { e.preventDefault(); void run("site", async () => ({ url: address })); }}>
          <label className="field">
            Web address
            <input type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="https://" required value={address} onChange={(e) => setAddress(e.target.value)} />
          </label>
          <button className="button" disabled={Boolean(busy)}>{busy === "site" ? "Reading the page…" : "Bring it in"}</button>
        </form>
        {problemFor("site")}
        {!pasting && <button type="button" className="link" onClick={() => setPasting(true)}>Paste the text instead</button>}
        {pasting && (
          <form onSubmit={(e) => { e.preventDefault(); void run("text", async () => ({ text })); }}>
            {problemFor("text")}
            <label className="field">
              Recipe text
              <textarea rows={6} required value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            <button className="button" disabled={Boolean(busy)}>{busy === "text" ? "Reading the text…" : "Use this text"}</button>
          </form>
        )}
      </section>

      <section className="way">
        <h2>By hand</h2>
        <p>Type in the ingredients and steps yourself.</p>
        <a className="button" href="#new">Start typing</a>
      </section>
    </main>
  );
}
