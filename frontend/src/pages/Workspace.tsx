import { FileImage, Trash2, UploadCloud } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Disclaimer, ErrorBox, ScanOverlay, Spinner } from "../components/ui";
import { api, ApiError } from "../lib/api";
import type { Analysis, Specialty } from "../types";

const OK_EXT = ["jpg", "jpeg", "png", "dcm"];
const MAX_MB = 25;

export default function Workspace() {
  const { specialty: id = "" } = useParams();
  const nav = useNavigate();
  const [spec, setSpec] = useState<Specialty | null>(null);
  const [history, setHistory] = useState<Analysis[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [patientId, setPatientId] = useState("");
  const [scanType, setScanType] = useState("");
  const [demo, setDemo] = useState(false);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const loadHistory = useCallback(() => api.history(id).then(setHistory).catch(() => {}), [id]);
  useEffect(() => {
    api.specialty(id).then((s) => { setSpec(s); setScanType(s.accepted_scan_types[0]); }).catch((e) => setErr(e.message));
    loadHistory();
  }, [id, loadHistory]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const pick = (f: File | undefined) => {
    setErr("");
    if (!f) return;
    const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
    if (!OK_EXT.includes(ext)) return setErr(`Unsupported format ".${ext}". Use JPG, JPEG, PNG or DICOM (.dcm).`);
    if (f.size > MAX_MB * 1024 * 1024) return setErr(`File is larger than ${MAX_MB} MB.`);
    if (f.size === 0) return setErr("File is empty.");
    setFile(f);
    // DICOM cannot be previewed natively in the browser; it is rendered server-side after analysis.
    setPreview(ext === "dcm" ? null : URL.createObjectURL(f));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file || !spec) return;
    setBusy(true); setErr(""); setProgress(0);
    const fd = new FormData();
    fd.append("file", file); fd.append("patient_id", patientId.trim()); fd.append("scan_type", scanType); fd.append("demo", String(demo));
    try {
      const a = await api.analyze(id, fd, setProgress);
      nav(`/results/${a.id}`);
    } catch (x) {
      setErr(x instanceof ApiError ? x.message : "Unexpected error");
      setBusy(false);
    }
  };

  if (!spec) return err ? <div className="mx-auto max-w-3xl p-8"><ErrorBox>{err}</ErrorBox></div> : <div className="p-10"><Spinner label="Loading workspace…" /></div>;
  const comingSoon = spec.status !== "available";

  return (
    <div className="mx-auto grid max-w-7xl gap-6 px-5 py-10 lg:grid-cols-[1.2fr_1fr]">
      <div>
        <Link to="/diagnostics" className="text-sm text-silver hover:text-cyan">← All modules</Link>
        <p className="eyebrow mt-4">{spec.modality}</p>
        <h1 className="h-display text-3xl">{spec.title}</h1>

        {comingSoon && (
          <div className="mt-5 rounded-xl border border-violet/40 bg-violet/10 p-4 text-sm">
            <b className="text-ice">Coming Soon — no trained model is installed for this specialty.</b>
            <p className="mt-1 text-silver">The platform will not produce a prediction. You can run a <b>pipeline check</b> (validation + preprocessing only) to verify uploads work.</p>
            {spec.suggested_datasets.length > 0 && <p className="mt-2 text-xs text-silver">Suggested public datasets for training: {spec.suggested_datasets.join(" · ")}</p>}
          </div>
        )}

        <form onSubmit={submit} className="glass mt-5 space-y-5 p-6">
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]); }}
            className={`grid cursor-pointer place-items-center rounded-xl border-2 border-dashed p-8 text-center transition ${drag ? "border-cyan bg-cyan/10" : "border-white/15 hover:border-cyan/60"}`}
            onClick={() => input.current?.click()} role="button" tabIndex={0} aria-label="Upload medical image"
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}>
            <input ref={input} type="file" hidden accept=".jpg,.jpeg,.png,.dcm" onChange={(e) => pick(e.target.files?.[0])} />
            {file ? (
              <div className="flex items-center gap-3 text-sm"><FileImage className="h-6 w-6 text-cyan" />
                <span>{file.name} <span className="text-silver">({(file.size / 1048576).toFixed(2)} MB)</span></span>
                <button type="button" aria-label="Remove file" onClick={(e) => { e.stopPropagation(); setFile(null); setPreview(null); }}><Trash2 className="h-4 w-4 text-silver hover:text-red-300" /></button>
              </div>
            ) : (
              <><UploadCloud className="h-9 w-9 text-cyan" /><p className="mt-2 font-medium">Drag &amp; drop or click to browse</p><p className="text-xs text-silver">{spec.input_hint} · JPG, PNG, DICOM · max {MAX_MB} MB</p></>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="pid">Patient ID (pseudonym)</label>
              <input id="pid" className="input" required pattern="[A-Za-z0-9_\-]{1,64}" maxLength={64} value={patientId} onChange={(e) => setPatientId(e.target.value)} placeholder="e.g. PT-00123" />
              <p className="mt-1 text-xs text-silver">Never enter a real name or direct identifier.</p></div>
            <div><label className="label" htmlFor="st">Scan type</label>
              <select id="st" className="input" value={scanType} onChange={(e) => setScanType(e.target.value)}>{spec.accepted_scan_types.map((t) => <option key={t}>{t}</option>)}</select></div>
          </div>

          {comingSoon && spec.demo_mode_available && (
            <label className="flex items-start gap-2 text-sm text-silver"><input type="checkbox" className="mt-1 accent-cyan" checked={demo} onChange={(e) => setDemo(e.target.checked)} />
              Run pipeline check (DEMO MODE — validation &amp; preprocessing only, no prediction)</label>
          )}

          {busy && <div><div className="h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-gradient-to-r from-cyan to-violet transition-all" style={{ width: `${progress}%` }} /></div>
            <p className="mt-1 text-xs text-silver">{progress < 100 ? `Uploading… ${progress}%` : "Running AI analysis…"}</p></div>}
          {err && <ErrorBox>{err}</ErrorBox>}
          <button className="btn-primary w-full" disabled={!file || busy || !patientId.trim() || (comingSoon && !demo)}>
            {busy ? "Processing…" : comingSoon ? (demo ? "Run pipeline check" : "Coming Soon") : "Analyze image"}
          </button>
          <Disclaimer />
        </form>
      </div>

      <aside className="space-y-6">
        <div className="glass p-5"><h2 className="label">Preview</h2>
          {preview || busy ? <ScanOverlay active={busy} src={preview} /> : <div className="grid aspect-square place-items-center rounded-xl bg-black/40 text-sm text-silver">{file ? "DICOM preview is rendered after analysis" : "No image selected"}</div>}
        </div>
        <div className="glass p-5">
          <h2 className="label">Analysis history</h2>
          {history.length === 0 && <p className="text-sm text-silver">No analyses yet.</p>}
          <ul className="space-y-2">
            {history.slice(0, 8).map((h) => (
              <li key={h.id}><Link to={`/results/${h.id}`} className="flex items-center justify-between rounded-lg border border-white/5 px-3 py-2 text-sm hover:border-cyan/40">
                <span>{h.patient_id} · <b>{h.mode === "demo" ? "Pipeline check" : h.predicted_class}</b></span>
                <span className="text-xs text-silver">{new Date(h.created_at).toLocaleDateString()}</span></Link></li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
