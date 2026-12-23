import "@fontsource-variable/figtree";
import "@fontsource-variable/gabarito";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { isSample, supabaseKey, supabaseUrl } from "./config.ts";
import type { Store } from "./lib/store.ts";
import "./styles.css";

async function openStore(): Promise<Store | null> {
  if (import.meta.env.MODE === "sample") return (await import("./lib/sampleStore.ts")).createSampleStore();
  if (!supabaseUrl || !supabaseKey) return null;
  return (await import("./lib/supabaseStore.ts")).createSupabaseStore();
}

const store = await openStore();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {store ? <App store={store} sample={isSample} /> : <p className="page">This app isn't connected to its database yet. Add the project address and publishable key in src/config.ts.</p>}
  </StrictMode>,
);
