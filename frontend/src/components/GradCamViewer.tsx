import { Download, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { Spinner } from "./ui";

type Mode = "original" | "heatmap" | "overlay" | "compare";

export default function GradCamViewer({ analysisId }: { analysisId: number }) {
  const [urls, setUrls] = useState<{ original?: string; heatmap?: string; overlay?: string }>({});
  const [err, setErr] = useState("");
  const [mode, setMode] = useState<Mode>("overlay");
  const [opacity, setOpacity] = useState(0.6);
  const [zoom, setZoom] = useState(1);
  const [split, setSplit] = useState(50);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let dead = false;
    const made: string[] = [];
    Promise.all((["original", "heatmap", "overlay"] as const).map((k) => api.blobUrl(`/api/analysis/${analysisId}/image/${k}`)))
      .then(([o, h, v]) => { if (dead) return; made.push(o, h, v); setUrls({ original: o, heatmap: h, overlay: v }); })
      .catch((e) => !dead && setErr(e.message));
    return () => { dead = true; made.forEach(URL.revokeObjectURL); };
  }, [analysisId]);

  if (err) return <p className="text-sm text-red-300">{err}</p>;
  if (!urls.original) return <Spinner label="Loading visualization…" />;

  const imgStyle = { transform: `scale(${zoom})`, transition: "transform .2s" };
  const tabs: [Mode, string][] = [["original", "Original"], ["heatmap", "AI Attention Heatmap"], ["overlay", "Heatmap Overlay"], ["compare", "Compare slider"]];

  const exportPng = async () => {
    // Composite original + heatmap at the chosen opacity at full stored resolution.
    const [a, b] = await Promise.all([urls.original!, urls.heatmap!].map((u) => new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = u;
    })));
    const c = Object.assign(document.createElement("canvas"), { width: a.naturalWidth, height: a.naturalHeight });
    const g = c.getContext("2d")!;
    g.drawImage(a, 0, 0);
    if (mode !== "original") { g.globalAlpha = mode === "heatmap" ? 1 : opacity; g.drawImage(b, 0, 0, c.width, c.height); }
    c.toBlob((bl) => {
      if (!bl) return;
      const u = URL.createObjectURL(bl);
      Object.assign(document.createElement("a"), { href: u, download: `gradcam_${analysisId}.png` }).click();
      setTimeout(() => URL.revokeObjectURL(u), 2000);
    }, "image/png");
  };

  return (
    <section aria-labelledby="xai-title">
      <h3 id="xai-title" className="h-display text-xl">AI Explainability – Understanding Model Predictions</h3>
      <p className="mt-1 text-sm text-silver">Grad-CAM highlights the regions that influenced the model's prediction. These are <b className="text-ice">not confirmed disease locations</b>.</p>

      <div role="tablist" className="mt-4 flex flex-wrap gap-2">
        {tabs.map(([m, l]) => (
          <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${mode === m ? "bg-cyan text-navy" : "border border-white/10 text-silver hover:bg-white/10"}`}>{l}</button>
        ))}
      </div>

      <div ref={box} className="relative mt-3 aspect-square w-full overflow-hidden rounded-xl bg-black select-none">
        <div className="absolute inset-0" style={imgStyle}>
          {mode === "original" && <img src={urls.original} alt="Original scan" className="h-full w-full object-contain" />}
          {mode === "heatmap" && <img src={urls.heatmap} alt="Attention heatmap" className="h-full w-full object-contain" />}
          {mode === "overlay" && (
            <>
              <img src={urls.original} alt="Original scan" className="absolute inset-0 h-full w-full object-contain" />
              <img src={urls.heatmap} alt="Heatmap overlay" className="absolute inset-0 h-full w-full object-contain" style={{ opacity }} />
            </>
          )}
          {mode === "compare" && (
            <>
              <img src={urls.original} alt="Original scan" className="absolute inset-0 h-full w-full object-contain" />
              <img src={urls.overlay} alt="Overlay" className="absolute inset-0 h-full w-full object-contain" style={{ clipPath: `inset(0 0 0 ${split}%)` }} />
              <div className="absolute inset-y-0 w-0.5 bg-cyan shadow-neon" style={{ left: `${split}%` }} />
            </>
          )}
        </div>
        {mode === "compare" && (
          <input type="range" min={0} max={100} value={split} onChange={(e) => setSplit(+e.target.value)} aria-label="Comparison slider"
            className="absolute bottom-3 left-4 right-4 accent-cyan" />
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-silver">
        <div className="flex items-center gap-1">
          <button className="btn-ghost !p-2" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(1, +(z - 0.25).toFixed(2)))}><ZoomOut className="h-4 w-4" /></button>
          <span className="w-10 text-center font-mono">{Math.round(zoom * 100)}%</span>
          <button className="btn-ghost !p-2" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))}><ZoomIn className="h-4 w-4" /></button>
        </div>
        <label className="flex items-center gap-2">Overlay opacity
          <input type="range" min={0} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(+e.target.value)} className="accent-cyan" disabled={mode !== "overlay"} />
        </label>
        <button className="btn-ghost !py-2 ml-auto" onClick={exportPng}><Download className="h-4 w-4" />Export PNG</button>
      </div>

      <div className="mt-3 flex items-center gap-2 text-[11px] text-silver">
        <span>Lower</span><div className="h-2 flex-1 rounded-full" style={{ background: "linear-gradient(90deg,#2850ff,#ffe128,#ff281e)" }} /><span>Higher activation</span>
      </div>
    </section>
  );
}
