import { useState } from "react";
import type { Store } from "../lib/store.ts";
import { Icon, Problem } from "../ui/bits.tsx";

export function Account({ store, email, sample }: { store: Store; email: string; sample: boolean }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [problem, setProblem] = useState("");
  return (
    <main className="page narrow">
      <nav className="top"><a className="back" href="#"><Icon name="back" />Recipes</a></nav>
      <h1>Your account</h1>
      <p>Signed in as {email}.</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setDone(false);
          setProblem("");
          try {
            await store.changePassword(password);
            setPassword("");
            setDone(true);
          } catch (error) {
            setProblem((error as Error).message);
          }
          setBusy(false);
        }}
      >
        <label className="field">
          New password
          <input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
          <small>At least 8 characters.</small>
        </label>
        <Problem>{problem}</Problem>
        {done && <p role="status">Your password was changed.</p>}
        <button className="button primary" disabled={busy || sample}>Change password</button>
      </form>
      <button className="button" disabled={sample} onClick={() => void store.signOut()}>Sign out</button>
    </main>
  );
}
