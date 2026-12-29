import { useEffect, useState, type ReactNode } from "react";
import { confirmAction } from "@/components/confirmAction";
import { origin, workspaceFetch } from "../projects/projectApi";
import styles from "./Workspace.module.css";

type Session = { name: string; role: "Owner" | "Editor" | "Viewer"; used: number; quota: number };
type Member = Pick<Session, "name" | "role"> & { id: string; pending: boolean; revoked: boolean };

async function account<T = void>(path: string, body?: object, method = body ? "POST" : "GET"): Promise<T> {
  const response = await workspaceFetch(origin + "/api/account/" + path, {
    method,
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
    ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  if (response.status === 401 && path === "session") return null as T;
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    throw new Error(problem?.title || (response.status === 429 ? "Too many requests. Try again shortly." : "Account request failed."));
  }
  return response.status === 204 ? undefined as T : response.json();
}

function message(error: unknown) {
  return error instanceof Error && !(error instanceof TypeError) ? error.message : "Cannot reach the workspace. Your local library remains available.";
}

export function Workspace({ children }: { children: (session: Session) => ReactNode }) {
  const [session, setSession] = useState<Session | null>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [activate, setActivate] = useState(false);
  const [manage, setManage] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let current = true;
    const refresh = () => setRevision(n => n + 1);
    account<Session | null>("session").then(value => {
      if (!current) return;
      setSession(value);
      setError("");
      if (!value) setManage(false);
    }).catch(reason => { if (current) setError(message(reason)); });
    window.addEventListener("workspace-change", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      current = false;
      window.removeEventListener("workspace-change", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [revision]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
      setManage(false);
      setRevision(n => n + 1);
    } catch (reason) {
      setError(message(reason));
    } finally {
      setBusy(false);
    }
  }

  return <>
    <section className={styles.card} aria-label="Shared workspace" aria-busy={busy}>
      {error && <p role="alert">{error} <button onClick={() => setRevision(n => n + 1)}>Retry</button></p>}
      {session === undefined && !error && <p role="status">Checking workspace access…</p>}
      {session === null && <>
        <h3>{activate ? "Activate or recover account" : "Shared workspace"}</h3>
        <p>{activate ? "Use your private code and a new password of at least 12 characters with uppercase, lowercase, a number and a symbol." : "Invitation only · Sign in to access server projects and audio."}</p>
        <form key={String(activate)} onSubmit={e => {
          e.preventDefault();
          const fields = Object.fromEntries(new FormData(e.currentTarget));
          void run(async () => {
            if (activate) {
              await account("activate", fields);
              setActivate(false);
            }
            await account("login", { name: fields.name, password: fields.password });
          });
        }}>
          <input name="name" autoComplete="username" aria-label="Username" placeholder="Username" required maxLength={100}/>
          {activate && <input name="code" aria-label="Activation code" placeholder="Activation code" autoComplete="off" required/>}
          <input name="password" type="password" aria-label="Password" placeholder="Password" required minLength={12} maxLength={256} autoComplete={activate ? "new-password" : "current-password"}/>
          <button className={styles.primary} disabled={busy}>{activate ? "Activate and sign in" : "Sign in"}</button>
          <button type="button" disabled={busy} onClick={() => { setActivate(!activate); setError(""); }}>{activate ? "Back to sign in" : "Use invitation or recovery code"}</button>
        </form>
      </>}
      {session && <>
        <div>
          <strong>{session.name} · {session.role}</strong>
          <span>{(session.used / 1048576).toFixed(2)} / {(session.quota / 1048576).toFixed(1)} MiB</span>
          <meter aria-label="Shared storage" value={session.used} max={session.quota} />
          {session.used >= session.quota * 0.8 && <strong>Storage nearly full</strong>}
          {session.role === "Owner" && <button onClick={() => setManage(!manage)}>{manage ? "Close members" : "Members"}</button>}
          <button disabled={busy} onClick={() => run(async () => {
            await account("logout", {});
            setSession(null);
          })}>Sign out</button>
        </div>
        {manage && session.role === "Owner" && <Members/>}
      </>}
    </section>
    {session && children(session)}
  </>;
}

function Members() {
  const [members, setMembers] = useState<Member[]>();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    account<Member[]>("members").then(setMembers).catch(e => setError(message(e)));
  }, []);

  async function change(path: string, name: string, body?: object) {
    if (path.endsWith("/reset") && !(await confirmAction("Issue a replacement code for " + name + "? The existing password, sessions and previous code will stop working immediately."))) return;
    if (!body && !(await confirmAction("Revoke access for " + name + "? Existing shared clips will remain."))) return;
    setBusy(true);
    setError("");
    setCode("");
    try {
      const result = await account<{code: string} | undefined>(path, body, body ? "POST" : "DELETE");
      if (result) setCode(name + " · " + result.code);
      setMembers(await account<Member[]>("members"));
    } catch (reason) {
      setError(message(reason));
    } finally { setBusy(false); }
  }
  return <fieldset disabled={busy}>
    <legend>Workspace members</legend>
    <form onSubmit={e => {
      e.preventDefault();
      const fields = Object.fromEntries(new FormData(e.currentTarget));
      void change("invite", String(fields.name), fields);
    }}>
      <input required name="name" aria-label="New username" placeholder="New username" pattern="[A-Za-z0-9_.\-]{3,60}" title="3–60 letters, digits, dots, underscores or hyphens"/>
      <select name="role" aria-label="Access level"><option>Viewer</option><option>Editor</option></select>
      <button className={styles.primary}>Create invitation</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {code && <p role="status">Share privately. Single use, expires in 24 hours. <code>{code}</code></p>}
    {!members && !error && <p role="status">Loading members…</p>}
    {members?.map(m => <div key={m.id}>
      <strong>{m.name}</strong> {m.role} {m.revoked ? "· Revoked" : m.pending ? "· Pending" : ""}
      {m.role !== "Owner" && !m.revoked && <>
        <button onClick={() => change(m.id + "/reset", m.name, {})}>New code</button>
        <button onClick={() => change(m.id, m.name)}>Revoke</button>
      </>}
    </div>)}
  </fieldset>;
}
