/** Why one model gave no answer. */
export interface Failure {
  model: string;
  kind: "overloaded" | "minute_limit" | "daily_limit" | "no_free_use" | "refused" | "blocked" | "other";
  /** What Google said, short enough to show under the message. */
  detail: string;
}

interface GoogleError {
  code?: number | string;
  status?: string;
  message?: string;
  details?: { violations?: { quotaId?: string; quotaValue?: string }[] }[];
}

export function readFailure(model: string, http: number, body: string): Failure {
  let error: GoogleError = {};
  try {
    const parsed = JSON.parse(body);
    error = (Array.isArray(parsed) ? parsed[0] : parsed)?.error ?? {};
  } catch { /* not JSON: the status still says enough */ }
  const message = (error.message ?? "").replace(/\bAIza[\w-]+|\bAQ\.[\w.-]+/g, "[key]").replace(/\s+/g, " ");
  const quotas = (error.details ?? []).flatMap((d) => d.violations ?? []);
  const ids = quotas.map((q) => q.quotaId ?? "").join(" ");

  let kind: Failure["kind"] = "other";
  if (http === 429) {
    const none = quotas.length ? quotas.some((q) => q.quotaValue === "0") : false;
    if (none || /\blimit: 0\b/.test(message)) kind = "no_free_use";
    else if (/PerDay/i.test(ids) || /per day|daily/i.test(message)) kind = "daily_limit";
    else kind = "minute_limit";
  } else if (http >= 500) kind = "overloaded";
  else if (http === 401 || http === 403 || /api key/i.test(message)) kind = "refused";

  const parts = [`${model}: ${http}`, error.status ?? "", ids, message.slice(0, 220)];
  return { model, kind, detail: parts.filter(Boolean).join(" ") };
}

/** One message for the person, from what every model said. The one they can act on wins. */
export function explain(failures: Failure[]): { status: number; code: string; message: string } {
  const has = (kind: Failure["kind"]) => failures.some((f) => f.kind === kind);
  if (has("refused")) return { status: 502, code: "refused", message: "Google refused the Gemini key or its project. The details below say why." };
  if (has("overloaded") || has("minute_limit")) return { status: 503, code: "busy", message: "Google's free recipe reader is overloaded right now. Try again in a few minutes." };
  if (has("daily_limit")) return { status: 429, code: "daily_limit", message: "Today's free recipe reading is used up. Try again tomorrow, or add this one by hand." };
  if (has("no_free_use")) return { status: 429, code: "no_free_use", message: "Google isn't giving this Gemini key any free use. The details below say why." };
  if (has("blocked")) return { status: 422, code: "blocked", message: "Google's reader wouldn't copy out this recipe. Try once more, or add it by hand." };
  return { status: 502, code: "failed", message: "The recipe couldn't be read this time. Try again, or add it by hand." };
}
