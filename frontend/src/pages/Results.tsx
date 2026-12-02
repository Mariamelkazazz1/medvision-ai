import { motion } from "framer-motion";
import { FileDown, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import GradCamViewer from "../components/GradCamViewer";
import { ConfidenceRing, Disclaimer, ErrorBox, Spinner } from "../components/ui";
import { api } from "../lib/api";
import type { Analysis, Specialty } from "../types";

export default function Results() {
  const { id } = useParams();
  const nav = useNavigate();
  const [a, setA] = useState<Analysis | null>(null);
  const [spec, setSpec] = useState<Specialty | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.analysis(Number(id)).then((r) => { setA(r); api.specialty(r.specialty).then(setSpec); }).catch((e) => setErr(e.message));
  }, [id]);

  if (err) return <div className="mx-auto max-w-3xl p-8"><ErrorBox>{err}</ErrorBox></div>;
  if (!a) return <div className="p-10"><Spinner label="Loading result…" /></div>;
  const demo = a.mode === "demo";

  return (
    <div className="mx-auto max-w-7xl px-5 py-10">
      <Link to={`/diagnostics/${a.specialty}`} className="text-sm text-silver hover:text-cyan">← Back to workspace</Link>
      <p className="eyebrow mt-4">AI ANALYSIS RESULT</p>
      <h1 className="h-display text-3xl">{spec?.title ?? a.specialty}</h1>

      {demo && <div className="mt-4"><ErrorBox><b>DEMO MODE — no prediction was made.</b> {a.error}</ErrorBox></div>}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="glass space-y-6 p-6">
          {!demo && a.confidence != null && (
            <div className="flex flex-wrap items-center gap-6">
              <ConfidenceRing value={a.confidence} />
              <div>
                <div className="label">Predicted class</div>
                <div className={`h-display text-3xl ${a.is_abnormal ? "text-red-300" : "text-cyan"}`}>{a.predicted_class}</div>
                <div className="mt-1 text-xs text-silver">{a.is_abnormal ? "Flagged as abnormal class" : "Classified as normal"}</div>
              </div>
            </div>
          )}
          <dl className="grid grid-cols-2 gap-4 text-sm">
            {[
              ["Patient ID", a.patient_id], ["Specialty", spec?.title], ["Model", a.model_architecture ?? "—"], ["Model version", a.model_version ?? "—"],
              ["Explainability", demo ? "—" : "Grad-CAM"], ["Processing time", a.processing_ms != null ? `${a.processing_ms} ms` : "—"],
              ["Analysis date", new Date(a.created_at).toLocaleString()], ["Status", a.status],
            ].map(([k, v]) => <div key={k as string}><dt className="label">{k}</dt><dd>{v}</dd></div>)}
          </dl>
          {a.probabilities && (
            <div><div className="label">Class probabilities</div>
              {Object.entries(a.probabilities).sort((x, y) => y[1] - x[1]).map(([k, v]) => (
                <div key={k} className="mb-2 text-xs"><div className="flex justify-between"><span>{k}</span><span className="font-mono">{(v * 100).toFixed(1)}%</span></div>
                  <div className="h-1.5 rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-cyan to-neon" style={{ width: `${v * 100}%` }} /></div></div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            <button className="btn-primary" disabled={busy} onClick={async () => { setBusy(true); try { await api.downloadReport(a.id); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } }}>
              <FileDown className="h-4 w-4" />Download PDF report</button>
            <button className="btn-ghost" onClick={async () => { if (confirm("Delete this analysis and its images?")) { await api.deleteAnalysis(a.id); nav(`/diagnostics/${a.specialty}`); } }}>
              <Trash2 className="h-4 w-4" />Delete</button>
          </div>
          <Disclaimer />
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="glass p-6">
          {a.has_gradcam ? <GradCamViewer analysisId={a.id} /> : (
            <div><h3 className="label">Scan</h3><DemoImage id={a.id} /></div>
          )}
        </motion.div>
      </div>
    </div>
  );
}

function DemoImage({ id }: { id: number }) {
  const [src, setSrc] = useState<string>();
  useEffect(() => { let u: string; api.blobUrl(`/api/analysis/${id}/image/original`).then((x) => { u = x; setSrc(x); }).catch(() => {}); return () => { if (u) URL.revokeObjectURL(u); }; }, [id]);
  return src ? <img src={src} alt="Uploaded scan" className="w-full rounded-xl" /> : <Spinner />;
}
