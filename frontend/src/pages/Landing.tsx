import { motion } from "framer-motion";
import { Brain, Eye, Layers, ScanLine, ShieldCheck, Sparkles, Upload } from "lucide-react";
import { lazy, Suspense, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ConfidenceRing, ErrorBox } from "../components/ui";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { SpecialtyCard, useSpecialties } from "./Diagnostics";

const HeroScene = lazy(() => import("../components/HeroScene"));
const fade = { initial: { opacity: 0, y: 28 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: "-60px" }, transition: { duration: 0.6 } };

function Section({ id, eyebrow, title, children }: { id?: string; eyebrow: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mx-auto max-w-7xl scroll-mt-20 px-5 py-20">
      <motion.div {...fade}><p className="eyebrow">{eyebrow}</p><h2 className="h-display mt-2 max-w-3xl text-3xl sm:text-4xl">{title}</h2></motion.div>
      <div className="mt-10">{children}</div>
    </section>
  );
}

export default function Landing() {
  const { data: specs, err } = useSpecialties();
  const { user } = useAuth();
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

  return (
    <>
      {/* HERO */}
      <section className="relative isolate overflow-hidden">
        <div className="absolute inset-0 -z-10">
          <Suspense fallback={null}><HeroScene /></Suspense>
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-obsidian via-transparent to-obsidian/40" />
        </div>
        <div className="mx-auto flex min-h-[88vh] max-w-7xl flex-col justify-center px-5 py-20">
          <motion.p {...fade} className="eyebrow">MedVision AI · Explainable medical imaging</motion.p>
          <motion.h1 {...fade} className="h-display mt-4 max-w-3xl text-5xl leading-[1.05] sm:text-7xl">
            See Beyond <br /><span className="bg-gradient-to-r from-cyan via-neon to-violet bg-clip-text text-transparent">The Image.</span>
          </motion.h1>
          <motion.p {...fade} className="mt-6 max-w-xl text-lg text-silver">
            Empowering medical imaging with advanced artificial intelligence, deep learning, and explainable diagnostic intelligence.
          </motion.p>
          <motion.div {...fade} className="mt-9 flex flex-wrap gap-3">
            <Link to="/diagnostics" className="btn-primary">Explore AI Diagnostics</Link>
            <button className="btn-ghost" onClick={() => go("technology")}>Discover Our Technology</button>
          </motion.div>
        </div>
      </section>

      <Section id="about" eyebrow="About" title="An explainable AI platform built for research and clinical decision support">
        <div className="grid gap-5 md:grid-cols-3">
          {[
            [ShieldCheck, "Honest by design", "No simulated predictions. A specialty without a trained model is labelled Coming Soon, and reported metrics are only those measured on a held-out test set."],
            [Eye, "Explainable", "Every prediction ships with a real Grad-CAM heatmap computed from the trained network, so reviewers can see what influenced the model."],
            [Layers, "Modular", "Each specialty is an independent model service. Add a new one by training a model — no application rebuild."],
          ].map(([I, t, d]: any) => (
            <motion.div key={t} {...fade} className="glass p-6"><I className="h-6 w-6 text-cyan" /><h3 className="h-display mt-4 text-lg">{t}</h3><p className="mt-2 text-sm text-silver">{d}</p></motion.div>
          ))}
        </div>
      </Section>

      <Section id="specialties" eyebrow="Medical AI Specialties" title="Four dedicated diagnostic modules">
        {err && <ErrorBox>{err}</ErrorBox>}
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">{specs?.map((s, i) => <SpecialtyCard key={s.id} s={s} i={i} />)}</div>
      </Section>

      <Section id="how" eyebrow="How it works" title="From upload to explanation in four steps">
        <ol className="grid gap-5 md:grid-cols-4">
          {[[Upload, "Upload", "JPG, PNG or DICOM with a pseudonymous patient ID."], [ScanLine, "Preprocess", "OpenCV validation, resizing, normalization, tensor conversion."],
            [Brain, "Infer", "A specialty-specific CNN returns the class and confidence."], [Sparkles, "Explain", "Grad-CAM heatmap, overlay, comparison slider and PDF report."]].map(([I, t, d]: any, i) => (
            <motion.li key={t} {...fade} transition={{ delay: i * 0.08 }} className="glass p-6"><span className="font-mono text-xs text-cyan">0{i + 1}</span><I className="mt-3 h-6 w-6 text-neon" /><h3 className="h-display mt-3 text-lg">{t}</h3><p className="mt-1 text-sm text-silver">{d}</p></motion.li>))}
        </ol>
      </Section>

      <Section id="technology" eyebrow="AI Technology" title="Transfer learning on proven convolutional architectures">
        <div className="grid gap-5 md:grid-cols-2">
          <div className="glass p-6"><h3 className="h-display text-lg">Deep learning engine</h3>
            <ul className="mt-3 space-y-2 text-sm text-silver">
              <li>• PyTorch with EfficientNet-B0 and ResNet backbones (ImageNet transfer learning)</li>
              <li>• Class-weighted loss and weighted sampling for imbalanced datasets</li>
              <li>• Patient-level train/val/test splitting to prevent data leakage</li>
              <li>• Evaluation: accuracy, precision, recall, F1, confusion matrix, ROC-AUC</li></ul></div>
          <div className="glass p-6"><h3 className="h-display text-lg">Platform</h3>
            <ul className="mt-3 space-y-2 text-sm text-silver">
              <li>• FastAPI + Pydantic REST API, PostgreSQL via SQLAlchemy</li>
              <li>• JWT auth with Researcher / Medical Professional / Administrator roles</li>
              <li>• React, TypeScript, Tailwind, Three.js / React Three Fiber, Framer Motion, Recharts</li>
              <li>• Dockerized; DICOM supported through pydicom</li></ul></div>
        </div>
      </Section>

      <Section id="xai" eyebrow="Explainable AI" title="AI Explainability – Understanding Model Predictions">
        <div className="grid items-center gap-8 md:grid-cols-2">
          <div className="space-y-4 text-silver">
            <p>Grad-CAM weights the final convolutional feature maps by the gradient of the predicted class, producing a heatmap of the regions that most influenced the output.</p>
            <p><b className="text-ice">Important:</b> the heatmap shows what influenced the model — not confirmed disease locations.</p>
            <div className="flex items-center gap-2 text-xs"><span>Lower</span><div className="h-2 flex-1 rounded-full" style={{ background: "linear-gradient(90deg,#2850ff,#ffe128,#ff281e)" }} /><span>Higher</span></div>
          </div>
          <div className="glass relative p-6">
            <span className="absolute right-4 top-4 rounded-full bg-violet/30 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-ice">Demonstration data — not a real prediction</span>
            <p className="eyebrow">AI ANALYSIS RESULT</p>
            <div className="mt-4 flex items-center gap-6"><ConfidenceRing value={0.947} size={140} />
              <dl className="space-y-1 text-sm"><div><span className="text-silver">Predicted Class: </span>Pneumonia</div><div><span className="text-silver">Confidence: </span>94.7%</div><div><span className="text-silver">Model: </span>EfficientNet-B0</div><div><span className="text-silver">Explainability: </span>Grad-CAM</div></dl></div>
          </div>
        </div>
      </Section>

      <Section id="features" eyebrow="Platform features" title="Everything a research imaging workflow needs">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {["Drag-and-drop upload with validation & progress", "DICOM, JPG, PNG support", "Real Grad-CAM with zoom, slider & opacity control", "High-resolution PNG export", "Branded PDF reports", "Analysis history & dashboard", "Role-based access control", "Privacy-conscious storage (pseudonymous IDs, derived PNGs only)", "Extensible specialty registry"].map((f, i) => (
            <motion.div key={f} {...fade} transition={{ delay: (i % 3) * 0.06 }} className="glass px-5 py-4 text-sm">{f}</motion.div>))}
        </div>
        <div className="mt-8 text-center">{user ? <Link to="/dashboard" className="btn-primary">Open dashboard</Link> : <Link to="/signin" className="btn-primary">Create your account</Link>}</div>
      </Section>

      <Section id="contact" eyebrow="Contact" title="Talk to the MedVision team"><ContactForm /></Section>
    </>
  );
}

function ContactForm() {
  const [f, setF] = useState({ name: "", email: "", message: "" });
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [err, setErr] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setState("busy"); setErr("");
    try { await api.contact(f); setState("done"); setF({ name: "", email: "", message: "" }); }
    catch (x: any) { setErr(x.message); setState("idle"); }
  };
  return (
    <form onSubmit={submit} className="glass mx-auto max-w-xl space-y-4 p-6">
      {state === "done" && <div role="status" className="rounded-xl border border-cyan/40 bg-cyan/10 p-3 text-sm">Thanks — your message was received.</div>}
      {err && <ErrorBox>{err}</ErrorBox>}
      <div><label className="label" htmlFor="cn">Name</label><input id="cn" className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
      <div><label className="label" htmlFor="ce">Email</label><input id="ce" type="email" className="input" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
      <div><label className="label" htmlFor="cm">Message</label><textarea id="cm" className="input min-h-28" required minLength={10} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></div>
      <button className="btn-primary w-full" disabled={state === "busy"}>{state === "busy" ? "Sending…" : "Send message"}</button>
    </form>
  );
}
