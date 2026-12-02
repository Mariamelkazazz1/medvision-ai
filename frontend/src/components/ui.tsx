import { motion } from "framer-motion";
import { AlertTriangle, Loader2 } from "lucide-react";
import type { ReactNode } from "react";

export function Spinner({ label }: { label?: string }) {
  return <div className="flex items-center gap-2 text-silver text-sm"><Loader2 className="h-4 w-4 animate-spin" />{label}</div>;
}

export function ErrorBox({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="flex gap-3 rounded-xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-200">
      <AlertTriangle className="h-5 w-5 shrink-0" /><div>{children}</div>
    </div>
  );
}

export function Disclaimer({ className = "" }: { className?: string }) {
  return (
    <p className={`rounded-xl border border-violet/30 bg-violet/10 p-3 text-xs leading-relaxed text-silver ${className}`}>
      <b className="text-ice">Medical disclaimer:</b> Results are intended for research and decision-support purposes and are not a
      replacement for professional medical diagnosis.
    </p>
  );
}

export function ConfidenceRing({ value, size = 168 }: { value: number; size?: number }) {
  const r = size / 2 - 12, c = 2 * Math.PI * r;
  return (
    <div className="relative" style={{ width: size, height: size }} role="img" aria-label={`Confidence ${(value * 100).toFixed(1)} percent`}>
      <svg width={size} height={size} className="-rotate-90">
        <defs><linearGradient id="ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#00E5FF" /><stop offset="1" stopColor="#765CFF" /></linearGradient></defs>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,.08)" strokeWidth="10" fill="none" />
        <motion.circle cx={size / 2} cy={size / 2} r={r} stroke="url(#ring)" strokeWidth="10" strokeLinecap="round" fill="none"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - value) }} transition={{ duration: 1.4, ease: "easeOut" }}
          style={{ filter: "drop-shadow(0 0 8px rgba(0,229,255,.6))" }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div><div className="h-display text-3xl">{(value * 100).toFixed(1)}%</div><div className="text-[10px] uppercase tracking-widest text-silver">confidence</div></div>
      </div>
    </div>
  );
}

export function ScanOverlay({ active, src }: { active: boolean; src: string | null }) {
  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-black">
      {src && <img src={src} alt="Medical scan preview" className="h-full w-full object-contain" />}
      {active && (
        <>
          <motion.div className="scanline absolute inset-x-0 h-24" initial={{ top: "-20%" }} animate={{ top: "100%" }} transition={{ repeat: Infinity, duration: 1.8, ease: "linear" }} />
          <div className="absolute inset-0 bg-cyan/5 ring-1 ring-inset ring-cyan/40" />
          <div className="absolute bottom-3 left-3 font-mono text-xs text-cyan">ANALYZING…</div>
        </>
      )}
    </div>
  );
}
