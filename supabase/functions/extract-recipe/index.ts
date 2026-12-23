// Reads a recipe from photos, a web address or pasted text, and works out nutrition. Runs on Supabase so
// that the Gemini key never reaches the browser.
import { explain, readFailure, type Failure } from "./gemini.ts";
import { estimated, printed } from "./nutrition.ts";
import { pageText, publicUrl, recipeData } from "./page.ts";
import { ESTIMATE_PROMPT, ESTIMATE_SCHEMA, LABEL_PROMPT, LABEL_SCHEMA, PROMPT, SCHEMA } from "./prompt.ts";

const GEMINI = Deno.env.get("GEMINI_URL") ?? "https://generativelanguage.googleapis.com";
const MODELS = (Deno.env.get("GEMINI_MODELS") ?? "gemini-3.8-flash,gemini-3.6-flash,gemini-3.5-flash-lite,gemini-3.1-flash-lite").split(",");
// Supabase stops a free function after 150 seconds.
const TIME_FOR_GEMINI = 110_000;
const MAX_BODY = 14_000_000;
const MAX_PAGE = 4_000_000;
const MAX_TEXT = 60_000;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

class Problem extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly detail?: string) {
    super(message);
  }
}

const reply = (status: number, body: unknown) => Response.json(body, { status, headers: CORS });

/** Asks the database, with the caller's own sign-in, whether they are on the members list. */
async function isMember(req: Request): Promise<boolean> {
  const authorization = req.headers.get("authorization");
  const apikey = req.headers.get("apikey");
  if (!authorization || !apikey) return false;
  const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/is_member`, {
    method: "POST",
    headers: { authorization, apikey, "content-type": "application/json" },
    body: "{}",
  });
  return res.ok && (await res.json()) === true;
}

async function readLimited(body: ReadableStream<Uint8Array> | null, limit: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (body) {
    for await (const chunk of body) {
      size += chunk.length;
      if (size > limit) return null;
      chunks.push(chunk);
    }
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.length;
  }
  return all;
}

const UNREADABLE = "That website can't be read from here. Open the page, copy the recipe, and paste its text instead.";

async function readPage(address: string): Promise<{ text: string; url: string }> {
  let url = publicUrl(address);
  if (!url) throw new Problem(400, "bad_url", "That doesn't look like a web address. Copy it from your browser's address bar.");
  try {
    for (let hop = 0; hop < 6; hop++) {
      const res = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(15_000),
        headers: { "user-agent": "Mozilla/5.0 (compatible; RecipeImporter/1.0)", accept: "text/html,application/xhtml+xml" },
      });
      const next = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && next) {
        await res.body?.cancel();
        url = publicUrl(next, url.href);
        if (!url) break;
        continue;
      }
      if (!res.ok || !/html|text\/plain/.test(res.headers.get("content-type") ?? "")) {
        await res.body?.cancel();
        break;
      }
      const bytes = await readLimited(res.body, MAX_PAGE);
      if (!bytes) break;
      const charset = res.headers.get("content-type")?.match(/charset=["']?([\w-]+)/i)?.[1] ?? "utf-8";
      const html = new TextDecoder(charset).decode(bytes);
      const text = recipeData(html) ?? pageText(html);
      if (text.length < 80) break;
      return { text: text.slice(0, MAX_TEXT), url: url.href };
    }
  } catch (error) {
    console.error("page fetch failed", error);
  }
  throw new Problem(422, "unreadable", UNREADABLE);
}

type Part = { text: string } | { inlineData: { mimeType: string; data: string } };

async function askGemini(parts: Part[], prompt = PROMPT, schema: unknown = SCHEMA): Promise<Record<string, unknown>> {
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) throw new Problem(503, "no_key", "Reading recipes isn't set up yet: the Gemini key is missing.");
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: prompt }] },
    contents: [{ role: "user", parts }],
    generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema },
  });
  const stopAt = Date.now() + TIME_FOR_GEMINI;
  let failures: Failure[] = [];
  let models = MODELS;
  // A busy model often answers a few seconds later, so those get a second try.
  for (const wait of [0, 4_000]) {
    if (wait) {
      models = failures.filter((f) => f.kind === "overloaded" || f.kind === "minute_limit").map((f) => f.model);
      if (!models.length) break;
      failures = failures.filter((f) => !models.includes(f.model));
      await new Promise((done) => setTimeout(done, wait));
    }
    for (const model of models) {
      const left = stopAt - Date.now();
      if (left < 5_000) {
        failures.push({ model, kind: "overloaded", detail: `${model}: no time left to try` });
        continue;
      }
      const result = await askModel(model, key, body, Math.min(left, 45_000));
      if ("answer" in result) return result.answer;
      console.error(result.failure.detail);
      failures.push(result.failure);
    }
  }
  const { status, code, message } = explain(failures);
  throw new Problem(status, code, message, failures.map((f) => f.detail).join("\n"));
}

async function askModel(model: string, key: string, body: string, timeout: number): Promise<{ answer: Record<string, unknown> } | { failure: Failure }> {
  try {
    const res = await fetch(`${GEMINI}/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body,
      signal: AbortSignal.timeout(timeout),
    });
    if (!res.ok) return { failure: readFailure(model, res.status, await res.text()) };
    const data = await res.json();
    const candidate = data.candidates?.[0];
    const text = (candidate?.content?.parts ?? [])
      .filter((p: { thought?: boolean; text?: string }) => !p.thought && p.text)
      .map((p: { text: string }) => p.text)
      .join("");
    if (candidate?.finishReason === "STOP" && text) return { answer: JSON.parse(text) };
    const reason = candidate?.finishReason ?? data.promptFeedback?.blockReason ?? "no answer";
    return { failure: { model, kind: "blocked", detail: `${model}: stopped with ${reason}` } };
  } catch (error) {
    const slow = error instanceof DOMException && error.name === "TimeoutError";
    return { failure: { model, kind: slow ? "overloaded" : "other", detail: `${model}: ${slow ? "took too long" : "answer couldn't be used"}` } };
  }
}

async function handle(req: Request): Promise<Response> {
  if (!(await isMember(req))) throw new Problem(403, "not_member", "Sign in again to add recipes this way.");
  const bytes = await readLimited(req.body, MAX_BODY);
  if (!bytes) throw new Problem(413, "too_big", "Those photos are too large together. Use fewer pages.");
  let input: { images?: unknown; url?: unknown; text?: unknown; ingredients?: unknown; label?: unknown };
  try {
    input = JSON.parse(new TextDecoder().decode(bytes)) ?? {};
  } catch {
    throw new Problem(400, "bad_request", "Nothing to read was sent.");
  }

  if (Array.isArray(input.ingredients)) return reply(200, { nutrition: await estimate(input.ingredients) });
  if (typeof input.label === "string" && input.label) return reply(200, { nutrition: await readLabel(input.label) });

  let parts: Part[];
  let source = "";
  if (Array.isArray(input.images) && input.images.length > 0 && input.images.length <= 6 && input.images.every((i) => typeof i === "string")) {
    parts = [{ text: "Photos of the recipe, in page order:" }, ...input.images.map((data: string) => ({ inlineData: { mimeType: "image/jpeg", data } }))];
  } else if (typeof input.url === "string" && input.url.trim()) {
    const page = await readPage(input.url);
    source = page.url;
    parts = [{ text: `Taken from a web page:\n\n${page.text}` }];
  } else if (typeof input.text === "string" && input.text.trim()) {
    parts = [{ text: `Pasted text:\n\n${input.text.slice(0, MAX_TEXT)}` }];
  } else {
    throw new Problem(400, "bad_request", "Nothing to read was sent.");
  }

  const { found, printed_nutrition, ingredient_nutrition, ...recipe } = await askGemini(parts);
  if (!found || !Array.isArray(recipe.ingredients) || recipe.ingredients.length === 0) {
    const message = input.images
      ? "No recipe was found in that photo. Try again in good light with the whole page in view."
      : source ? UNREADABLE : "No recipe was found in that text. Include the ingredients and the steps.";
    throw new Problem(422, source ? "unreadable" : "not_found", message);
  }
  // A recipe is still worth having when its nutrition can't be worked out.
  const nutrition = printed(printed_nutrition) ?? estimated(ingredient_nutrition, recipe.ingredients.length);
  return reply(200, { recipe: { ...recipe, source: source || recipe.source, nutrition } });
}

async function estimate(ingredients: unknown[]) {
  if (!ingredients.length || ingredients.length > 100 || !ingredients.every((i) => typeof i === "string" && i.trim() && i.length <= 600)) {
    throw new Problem(400, "bad_request", "Add the ingredients first, then estimate the nutrition.");
  }
  const list = ingredients.map((line, i) => `${i + 1}. ${line}`).join("\n");
  const answer = await askGemini([{ text: `Ingredients:\n\n${list}` }], ESTIMATE_PROMPT, ESTIMATE_SCHEMA);
  const nutrition = estimated(answer.ingredient_nutrition, ingredients.length);
  if (!nutrition) throw new Problem(502, "failed", "The nutrition couldn't be worked out this time. Try again.");
  return nutrition;
}

async function readLabel(data: string) {
  const answer = await askGemini([{ inlineData: { mimeType: "image/jpeg", data } }], LABEL_PROMPT, LABEL_SCHEMA);
  const nutrition = printed(answer.printed_nutrition);
  if (!nutrition) throw new Problem(422, "not_found", "No nutrition facts for one serving were found in that photo. Try again in good light, up close.");
  return nutrition;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply(405, { code: "bad_request", message: "Use POST." });
  try {
    return await handle(req);
  } catch (error) {
    if (error instanceof Problem) return reply(error.status, { code: error.code, message: error.message, detail: error.detail });
    console.error(error);
    return reply(500, { code: "failed", message: "Something went wrong while reading the recipe. Try again." });
  }
});
