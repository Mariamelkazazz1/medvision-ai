import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ErrorBox, Spinner } from "../components/ui";
import { api } from "../lib/api";
import type { Summary } from "../types";

const C = ["#00E5FF", "#287BFF", "#765CFF", "#A8B8CA"];
const tip = { contentStyle: { background: "#07111F", border: "1px solid rgba(255,255,255,.12)", borderRadius: 12, color: "#F5FAFF" } };

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return <div className="glass p-5"><div className="label">{label}</div><div className="h-display text-3xl">{value}</div>{sub && <div className="text-xs text-silver">{sub}</div>}</div>;
}

export default function Dashboard() {
  const [s, setS] = useState<Summary | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { api.summary().then(setS).catch((e) => setErr(e.message)); }, []);
  if (err) return <div className="mx-auto max-w-3xl p-8"><ErrorBox>{err}</ErrorBox></div>;
  if (!s) return <div className="p-10"><Spinner label="Loading dashboard…" /></div>;

  const empty = s.total_scans === 0;
  const perf = s.model_status.filter((m) => m.test_metrics).map((m) => ({
    name: m.title.split(" ")[0], Accuracy: m.test_metrics!.accuracy * 100, Precision: m.test_metrics!.precision_macro * 100,
    Recall: m.test_metrics!.recall_macro * 100, F1: m.test_metrics!.f1_macro * 100,
  }));
  const donut = [{ name: "Normal", value: s.normal }, { name: "Abnormal", value: s.abnormal }];

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-5 py-10">
      <div><p className="eyebrow">Dashboard</p><h1 className="h-display text-3xl">Platform overview</h1>
        <p className="mt-1 text-sm text-silver">Every figure is computed from analyses stored in your account. Pipeline-check (demo) runs are excluded.</p></div>

      {empty && <div className="glass p-6 text-sm text-silver">No model-based analyses yet. <Link to="/diagnostics" className="text-cyan underline">Run your first analysis</Link> — charts fill in automatically.</div>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total analyzed scans" value={s.total_scans} />
        <Stat label="Normal" value={s.normal} />
        <Stat label="Abnormal" value={s.abnormal} />
        <Stat label="Avg processing" value={s.avg_processing_ms != null ? `${Math.round(s.avg_processing_ms)} ms` : "—"} sub={s.demo_runs ? `${s.demo_runs} pipeline-check run(s) excluded` : undefined} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="glass p-5 lg:col-span-2"><h2 className="label">Analysis activity</h2>
          <div className="h-64"><ResponsiveContainer><LineChart data={s.activity}><CartesianGrid stroke="rgba(255,255,255,.06)" /><XAxis dataKey="date" stroke="#A8B8CA" fontSize={11} /><YAxis allowDecimals={false} stroke="#A8B8CA" fontSize={11} /><Tooltip {...tip} />
            <Line type="monotone" dataKey="count" name="Analyses" stroke="#00E5FF" strokeWidth={2.5} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div></div>
        <div className="glass p-5"><h2 className="label">Normal vs abnormal</h2>
          <div className="h-64"><ResponsiveContainer><PieChart><Pie data={donut} dataKey="value" innerRadius={55} outerRadius={85} paddingAngle={3} stroke="none">
            {donut.map((_, i) => <Cell key={i} fill={i ? "#765CFF" : "#00E5FF"} />)}</Pie><Tooltip {...tip} /><Legend /></PieChart></ResponsiveContainer></div></div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="glass p-5"><h2 className="label">Specialty distribution</h2>
          <div className="h-64"><ResponsiveContainer><BarChart data={s.specialty_distribution}><CartesianGrid stroke="rgba(255,255,255,.06)" /><XAxis dataKey="specialty" stroke="#A8B8CA" fontSize={10} /><YAxis allowDecimals={false} stroke="#A8B8CA" fontSize={11} /><Tooltip {...tip} /><Legend />
            <Bar dataKey="count" name="Scans" fill="#287BFF" radius={[6, 6, 0, 0]} /><Bar dataKey="abnormal" name="Abnormal" fill="#765CFF" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></div>
        <div className="glass p-5"><h2 className="label">Model performance (held-out test set from training)</h2>
          {perf.length ? <div className="h-64"><ResponsiveContainer><BarChart data={perf}><CartesianGrid stroke="rgba(255,255,255,.06)" /><XAxis dataKey="name" stroke="#A8B8CA" fontSize={11} /><YAxis domain={[0, 100]} stroke="#A8B8CA" fontSize={11} /><Tooltip {...tip} /><Legend />
            {["Accuracy", "Precision", "Recall", "F1"].map((k, i) => <Bar key={k} dataKey={k} fill={C[i]} radius={[4, 4, 0, 0]} />)}</BarChart></ResponsiveContainer></div>
            : <p className="py-16 text-center text-sm text-silver">No trained models yet — no performance metrics to show. Metrics appear only after you train a model.</p>}</div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="glass p-5"><h2 className="label">Model status</h2>
          <ul className="space-y-2 text-sm">{s.model_status.map((m) => (
            <li key={m.id} className="flex items-center justify-between rounded-lg border border-white/5 px-3 py-2"><span>{m.title}<span className="ml-2 text-xs text-silver">{m.architecture}{m.version ? ` · v${m.version}` : ""}</span></span>
              <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${m.status === "available" ? "bg-cyan/15 text-cyan" : "bg-white/10 text-silver"}`}>{m.status === "available" ? "Ready" : "Coming soon"}</span></li>))}</ul></div>
        <div className="glass p-5"><h2 className="label">Recent analyses (timeline)</h2>
          {s.recent.length === 0 ? <p className="text-sm text-silver">Nothing yet.</p> :
            <ol className="relative space-y-3 border-l border-cyan/30 pl-4">{s.recent.map((r) => (
              <li key={r.id}><Link to={`/results/${r.id}`} className="block text-sm hover:text-cyan"><span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full bg-cyan" />
                {r.patient_id} · {r.mode === "demo" ? "Pipeline check" : `${r.predicted_class} (${((r.confidence ?? 0) * 100).toFixed(1)}%)`}
                <span className="block text-xs text-silver">{new Date(r.created_at).toLocaleString()}</span></Link></li>))}</ol>}</div>
      </div>
    </div>
  );
}
