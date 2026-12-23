import { expect, it } from "vitest";
import { explain, readFailure } from "../supabase/functions/extract-recipe/gemini.ts";

const quota = (quotaId: string, quotaValue: string, message = "You exceeded your current quota") =>
  JSON.stringify({ error: { code: 429, status: "RESOURCE_EXHAUSTED", message, details: [{ violations: [{ quotaId, quotaValue }] }] } });

it.each([
  [429, quota("GenerateRequestsPerDayPerProjectPerModel-FreeTier", "20"), "daily_limit"],
  [429, quota("GenerateRequestsPerMinutePerProjectPerModel-FreeTier", "5"), "minute_limit"],
  [429, quota("GenerateRequestsPerDayPerProjectPerModel-FreeTier", "0"), "no_free_use"],
  [429, JSON.stringify({ error: { message: "Quota exceeded for metric x, limit: 0, model: y" } }), "no_free_use"],
  [429, JSON.stringify({ error: { message: "Quota exceeded for metric x, limit: 20, model: y" } }), "minute_limit"],
  [503, "upstream", "overloaded"],
  [400, JSON.stringify({ error: { status: "INVALID_ARGUMENT", message: "API key not valid." } }), "refused"],
  [403, "{}", "refused"],
  [404, "{}", "other"],
])("%i %s", (http, body, kind) => expect(readFailure("m", http, body).kind).toBe(kind));

it("never repeats a key", () =>
  expect(readFailure("m", 403, JSON.stringify({ error: { message: "Key AIzaSyA-1_b is blocked" } })).detail).toBe("m: 403 Key [key] is blocked"));

it("names the cause the person can act on", () => {
  const f = (http: number) => readFailure("m", http, "{}");
  expect(explain([f(404), f(503)]).code).toBe("busy");
  expect(explain([f(503), f(403)]).code).toBe("refused");
  expect(explain([readFailure("m", 429, quota("PerDay", "0")), f(404)]).code).toBe("no_free_use");
});
