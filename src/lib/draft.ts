import type { RecipeContent } from "./types.ts";

// Phones often drop a web page from memory while the camera is open, so an
// unsaved recipe is kept in the browser until it is saved or thrown away.

export interface Draft {
  content: RecipeContent;
  /** Shown above the form after a scan or import. */
  notes?: string[];
  imported?: boolean;
  /** For each ingredient, the amount as originally written when it was converted. */
  written?: (string | null)[];
}

const key = (id: string) => `recipe-draft-${id}`;
const memory = new Map<string, string>();

export function loadDraft(id: string): Draft | null {
  let raw = memory.get(key(id)) ?? null;
  try {
    raw = localStorage.getItem(key(id)) ?? raw;
  } catch { /* private browsing: the in-memory copy still works */ }
  try {
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
}

export function saveDraft(id: string, draft: Draft): void {
  const raw = JSON.stringify(draft);
  memory.set(key(id), raw);
  try {
    localStorage.setItem(key(id), raw);
  } catch { /* see above */ }
}

export function clearDraft(id: string): void {
  memory.delete(key(id));
  try {
    localStorage.removeItem(key(id));
  } catch { /* see above */ }
}
