import { useState } from "react";
import type { Store } from "../lib/store.ts";
import { Problem } from "../ui/bits.tsx";
import { Dish } from "../ui/Dish.tsx";

export function SignIn({ store }: { store: Store }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  return (
    <main className="sign-in">
      <Dish seed="welcome" />
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setProblem("");
          try {
            await store.signIn(email, password);
          } catch (error) {
            setProblem((error as Error).message);
          }
          setBusy(false);
        }}
      >
        <h1>Our recipes</h1>
        <label className="field">
          Email
          <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          Password
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <Problem>{problem}</Problem>
        <button className="button primary wide" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </main>
  );
}
