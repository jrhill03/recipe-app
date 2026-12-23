/** Checks an address before the function visits it: public web sites only. */
export function publicUrl(raw: string, base?: string): URL | null {
  let url: URL;
  try {
    const text = raw.trim();
    url = base ? new URL(text, base) : new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/\.$/, "");
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password || (url.port && url.port !== "80" && url.port !== "443")) return null;
  // No bare names, IP addresses or internal networks.
  if (!host.includes(".") || host.startsWith("[") || /^[\d.]+$/.test(host)) return null;
  if (/\.(local|localhost|internal|lan|home|arpa)$/i.test(host)) return null;
  return url;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", frac12: "½", frac14: "¼", frac34: "¾", deg: "°", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", eacute: "é" };
const decode = (s: string) =>
  s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, code: string) => {
    if (code[0] !== "#") return ENTITIES[code] ?? all;
    const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all;
  });

const isRecipe = (node: Record<string, unknown>) => [node["@type"]].flat().includes("Recipe");

function findRecipe(node: unknown, depth = 0): Record<string, unknown> | null {
  if (!node || typeof node !== "object" || depth > 6) return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findRecipe(child, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  const object = node as Record<string, unknown>;
  if (isRecipe(object)) return object;
  return findRecipe(object["@graph"], depth + 1) ?? findRecipe(object.mainEntity, depth + 1);
}

/** Most recipe sites include the recipe as data for search engines. That is the cleanest copy. */
export function recipeData(html: string): string | null {
  for (const [, body] of html.matchAll(/<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const recipe = findRecipe(JSON.parse(body.trim().replace(/[\u0000-\u001f]+/g, " ")));
      if (!recipe?.recipeIngredient) continue;
      const { name, recipeYield, recipeCuisine, recipeCategory, recipeIngredient, recipeInstructions, nutrition } = recipe;
      return JSON.stringify({ name, recipeYield, recipeCuisine, recipeCategory, recipeIngredient, recipeInstructions, nutrition });
    } catch { /* one broken block shouldn't stop the others */ }
  }
  return null;
}

export function pageText(html: string): string {
  return decode(
    html
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|noscript|svg|nav|footer|iframe|template)\b[\s\S]*?<\/\1\s*>/gi, " ")
      .replace(/<\/?(p|div|li|ul|ol|br|h[1-6]|tr|section|article)\b[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[^\S\n]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}
