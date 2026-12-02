import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { ErrorBox } from "../components/ui";
import { useAuth } from "../lib/auth";

export default function AuthPage() {
  const { user, login, register } = useAuth();
  const nav = useNavigate();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [f, setF] = useState({ email: "", password: "", full_name: "", role: "researcher" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/diagnostics" replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      if (mode === "login") await login(f.email, f.password); else await register(f);
      nav("/diagnostics");
    } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
  };
  const set = (k: keyof typeof f) => (e: any) => setF({ ...f, [k]: e.target.value });

  return (
    <div className="mx-auto grid min-h-[70vh] max-w-md place-items-center px-5 py-16">
      <form onSubmit={submit} className="glass w-full space-y-4 p-8">
        <p className="eyebrow">{mode === "login" ? "Welcome back" : "Create account"}</p>
        <h1 className="h-display text-3xl">{mode === "login" ? "Sign in" : "Join MedVision AI"}</h1>
        {err && <ErrorBox>{err}</ErrorBox>}
        {mode === "register" && (
          <div><label className="label" htmlFor="fn">Full name</label><input id="fn" className="input" required minLength={2} value={f.full_name} onChange={set("full_name")} /></div>
        )}
        <div><label className="label" htmlFor="em">Email</label><input id="em" type="email" className="input" required value={f.email} onChange={set("email")} autoComplete="email" /></div>
        <div><label className="label" htmlFor="pw">Password</label>
          <input id="pw" type="password" className="input" required minLength={mode === "register" ? 10 : 1} value={f.password} onChange={set("password")} autoComplete={mode === "login" ? "current-password" : "new-password"} />
          {mode === "register" && <p className="mt-1 text-xs text-silver">At least 10 characters, with letters and digits.</p>}
        </div>
        {mode === "register" && (
          <div><label className="label" htmlFor="rl">Role</label>
            <select id="rl" className="input" value={f.role} onChange={set("role")}>
              <option value="researcher">Researcher</option>
              <option value="medical_professional">Medical Professional</option>
            </select>
            <p className="mt-1 text-xs text-silver">Administrator accounts are assigned by an existing administrator.</p>
          </div>
        )}
        <button className="btn-primary w-full" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</button>
        <button type="button" className="w-full text-center text-sm text-silver hover:text-cyan" onClick={() => { setMode(mode === "login" ? "register" : "login"); setErr(""); }}>
          {mode === "login" ? "No account? Register" : "Already registered? Sign in"}
        </button>
      </form>
    </div>
  );
}
