// Makes a few small database requests, because Supabase pauses a free project
// that has had little database activity for a week.
import { readFileSync } from "node:fs";

const config = readFileSync(new URL("../src/config.ts", import.meta.url), "utf8");
const value = (name) => config.match(new RegExp(`const ${name} = "([^"]*)"`))?.[1];
const url = value("PROJECT_URL");
const key = value("PUBLISHABLE_KEY");
if (!url || !key) {
  console.log("src/config.ts has no project yet, so there is nothing to keep awake.");
  process.exit(0);
}
for (let i = 0; i < 5; i++) {
  const res = await fetch(`${url}/rest/v1/rpc/ping`, { method: "POST", headers: { apikey: key, "content-type": "application/json" }, body: "{}" });
  if (!res.ok) throw new Error(`The database answered ${res.status}: ${await res.text()}`);
  console.log("Database time:", await res.json());
}
