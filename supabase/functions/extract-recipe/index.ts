// Reads a recipe from photos, a web address or pasted text. Runs on Supabase so
// that the Gemini key never reaches the browser.
import { pageText, publicUrl, recipeData } from "./page.ts";
import { PROMPT, SCHEMA } from "./prompt.ts";

const GEMINI = Deno.env.get("GEMINI_URL") ?? "https://generativelanguage.googleapis.com";
const MODELS = (Deno.env.get("GEMINI_MODELS") ?? "gemini-3.8-flash,gemini-3.5-flash-lite").split(",");
const MAX_BODY = 14_000_000;
const MAX_PAGE = 4_000_000;
const MAX_TEXT = 60_000;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

class Problem extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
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

async function askGemini(parts: Part[]): Promise<Record<string, unknown>> {
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) throw new Problem(503, "no_key", "Reading recipes isn't set up yet: the Gemini key is missing.");
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: PROMPT }] },
    contents: [{ role: "user", parts }],
    generationConfig: { responseMimeType: "application/json", responseJsonSchema: SCHEMA },
  });
  let busy = false;
  for (const model of MODELS) {
    try {
      const res = await fetch(`${GEMINI}/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body,
        signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) {
        console.error(model, res.status, (await res.text()).slice(0, 500));
        busy ||= res.status === 429 || res.status === 503;
        continue;
      }
      const data = await res.json();
      const candidate = data.candidates?.[0];
      const text = (candidate?.content?.parts ?? [])
        .filter((p: { thought?: boolean; text?: string }) => !p.thought && p.text)
        .map((p: { text: string }) => p.text)
        .join("");
      if (candidate?.finishReason === "STOP" && text) return JSON.parse(text);
      console.error(model, "no usable answer", candidate?.finishReason, data.promptFeedback);
    } catch (error) {
      console.error(model, error);
    }
  }
  if (busy) throw new Problem(429, "busy", "The free recipe reader is busy or has reached its limit for now. Try again later, or add the recipe by hand.");
  throw new Problem(502, "failed", "The recipe couldn't be read this time. Try again, or add it by hand.");
}

async function handle(req: Request): Promise<Response> {
  if (!(await isMember(req))) throw new Problem(403, "not_member", "Sign in again to add recipes this way.");
  const bytes = await readLimited(req.body, MAX_BODY);
  if (!bytes) throw new Problem(413, "too_big", "Those photos are too large together. Use fewer pages.");
  let input: { images?: unknown; url?: unknown; text?: unknown };
  try {
    input = JSON.parse(new TextDecoder().decode(bytes)) ?? {};
  } catch {
    throw new Problem(400, "bad_request", "Nothing to read was sent.");
  }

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

  const { found, ...recipe } = await askGemini(parts);
  if (!found || !Array.isArray(recipe.ingredients) || recipe.ingredients.length === 0) {
    const message = input.images
      ? "No recipe was found in that photo. Try again in good light with the whole page in view."
      : source ? UNREADABLE : "No recipe was found in that text. Include the ingredients and the steps.";
    throw new Problem(422, source ? "unreadable" : "not_found", message);
  }
  return reply(200, { recipe: { ...recipe, source: source || recipe.source } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply(405, { code: "bad_request", message: "Use POST." });
  try {
    return await handle(req);
  } catch (error) {
    if (error instanceof Problem) return reply(error.status, { code: error.code, message: error.message });
    console.error(error);
    return reply(500, { code: "failed", message: "Something went wrong while reading the recipe. Try again." });
  }
});
