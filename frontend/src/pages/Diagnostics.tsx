import { motion } from "framer-motion";
import { ArrowRight, Lock } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ErrorBox, Spinner } from "../components/ui";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { Specialty } from "../types";

export function SpecialtyCard({ s, i = 0 }: { s: Specialty; i?: number }) {
  const { user } = useAuth();
  const ready = s.status === "available";
  const to = user ? `/diagnostics/${s.id}` : "/signin";
  return (
    <motion.div initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }}
      whileHover={{ y: -6 }} className="glass group flex flex-col p-6">
      <div className="flex items-center justify-between">
        <span className="eyebrow">0{i + 1} · {s.modality}</span>
        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${ready ? "bg-cyan/15 text-cyan" : "bg-white/10 text-silver"}`}>
          {ready ? "Model ready" : "Coming soon"}
        </span>
      </div>
      <h3 className="h-display mt-4 text-xl">{s.title}</h3>
      <p className="mt-2 flex-1 text-sm text-silver">{s.description}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {s.classes.map((c) => <span key={c} className="rounded-md border border-white/10 px-2 py-0.5 text-xs text-silver">{c}</span>)}
      </div>
      {ready && s.metrics && (
        <p className="mt-3 font-mono text-xs text-silver">Held-out test: acc {(s.metrics.accuracy * 100).toFixed(1)}% · F1 {(s.metrics.f1_macro * 100).toFixed(1)}% (n={s.metrics.n_test})</p>
      )}
      <Link to={to} className={`mt-5 ${ready ? "btn-primary" : "btn-ghost"}`}>
        {ready ? <>Open workspace <ArrowRight className="h-4 w-4" /></> : <><Lock className="h-4 w-4" />Pipeline check only</>}
      </Link>
    </motion.div>
  );
}

export function useSpecialties() {
  const [data, setData] = useState<Specialty[] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { api.specialties().then(setData).catch((e) => setErr(e.message)); }, []);
  return { data, err };
}

export default function Diagnostics() {
  const { data, err } = useSpecialties();
  return (
    <div className="mx-auto max-w-7xl px-5 py-14">
      <p className="eyebrow">AI Diagnostics</p>
      <h1 className="h-display mt-2 text-4xl">Choose a diagnostic module</h1>
      <p className="mt-2 max-w-2xl text-silver">Each specialty runs its own independently trained model. A module without a trained model is labelled Coming Soon and never returns a prediction.</p>
      <div className="mt-8">
        {err && <ErrorBox>{err}</ErrorBox>}
        {!data && !err && <Spinner label="Loading modules…" />}
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">{data?.map((s, i) => <SpecialtyCard key={s.id} s={s} i={i} />)}</div>
      </div>
    </div>
  );
}
