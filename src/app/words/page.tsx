"use client";

import { useCallback, useEffect, useState } from "react";

/* Side screen for the live demo: put it on the right half of the display, the app on the left.
   Each moment of the demo gets its big words. Space / arrows / click to advance. */

type Moment = { tag: string; big: string; words: string[]; line: string };
const MOMENTS: Moment[] = [
  { tag: "Brévane · Paris + Lyon", big: "One ontology", words: ["Ground truth", "Data fusion", "Provenance"], line: "Two CRMs, two accounting tools, paper slips: one model of the business." },
  { tag: "1 · The client calls", big: "Voice-first intake", words: ["Agentic AI", "Zero-PII redaction", "Intent detection"], line: "The client speaks. Names are removed before any model sees them. A request is drafted." },
  { tag: "2 · Dispatch", big: "Deterministic dispatch", words: ["Skills matching", "Human confirmation", "Explainable"], line: "Code, not AI, picks the technician. Same input, same answer. The client confirms first." },
  { tag: "3 · The technician dictates", big: "Voice to report", words: ["Structured extraction", "Van-stock lookup", "Hands-free"], line: "A voice note becomes a structured visit report. The part is found in the nearest van." },
  { tag: "4 · The invoice", big: "Signed actions", words: ["Human in the loop", "Signature thresholds", "Warranty recovery"], line: "Every euro computed by rules. A person signs. A second, different person from €5,000." },
  { tag: "5 · The journal", big: "Tamper-evident", words: ["Chained audit log", "Append-only", "Accountability"], line: "Each action is one line hashed to the previous one. Nothing can be deleted." },
  { tag: "6 · Collections", big: "Cash recovered", words: ["Days sales outstanding", "Drafted reminders", "No auto-send"], line: "Overdue invoices surface, reminders are drafted, a human sends." },
  { tag: "7 · Growth", big: "Predictive revenue", words: ["Churn risk", "Heatwave playbook", "Contract renewals"], line: "Weather and machine history turn into offers before the breakdown." },
  { tag: "8 · Management", big: "Decision cockpit", words: ["Single pane of glass", "Unit economics", "Time bank"], line: "Hours saved are reallocated: the van kit funds the leak checks." },
  { tag: "Trust", big: "Shadow mode", words: ["Earned autonomy", "Least privilege", "Reversible by design"], line: "The AI proposes, humans decide, autonomy is earned with evidence." },
  { tag: "The offer", big: "€0 to start", words: ["€600 / month", "10% of gains", "Capped €9,900 / year"], line: "We only win when Brévane saves money." },
];

export default function Words() {
  const [i, setI] = useState(0);
  const next = useCallback(() => setI((v) => Math.min(MOMENTS.length - 1, v + 1)), []);
  const prev = useCallback(() => setI((v) => Math.max(0, v - 1)), []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === "PageDown") { e.preventDefault(); next(); }
      if (e.key === "ArrowLeft" || e.key === "ArrowUp" || e.key === "PageUp") { e.preventDefault(); prev(); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [next, prev]);
  const m = MOMENTS[i];

  return (
    <div onClick={next} className="relative flex min-h-dvh cursor-pointer select-none flex-col justify-between overflow-hidden px-[6vw] py-[6vh] text-white"
      style={{ background: "radial-gradient(900px 700px at 80% 10%, rgba(112,101,241,0.45), transparent 60%), radial-gradient(800px 600px at 0% 100%, rgba(69,166,242,0.3), transparent 60%), #0b0a1a" }}>
      <div className="flex items-center justify-between text-xs uppercase tracking-[0.3em] text-white/45">
        <span>Brévane × AI</span><span>{i + 1} / {MOMENTS.length}</span>
      </div>

      <div key={i} className="w-rise">
        <div className="text-sm font-medium uppercase tracking-[0.25em] text-[#b1aaff]">{m.tag}</div>
        <h1 className="mt-3 text-[clamp(44px,7.5vw,120px)] font-semibold leading-[0.95] tracking-[-0.035em]"
          style={{ background: "linear-gradient(100deg,#ffffff 0%,#d3cfff 45%,#7ec8ff 100%)", WebkitBackgroundClip: "text", color: "transparent" }}>{m.big}</h1>
        <div className="mt-8 space-y-2">
          {m.words.map((w, k) => (
            <div key={w} className="w-word text-[clamp(22px,3vw,44px)] font-medium leading-tight text-white/85" style={{ animationDelay: `${250 + k * 180}ms` }}>
              <span className="mr-3 text-[#8f86fb]">—</span>{w}
            </div>
          ))}
        </div>
        <p className="w-word mt-8 max-w-[34ch] text-[clamp(15px,1.4vw,20px)] leading-relaxed text-white/55" style={{ animationDelay: "850ms" }}>{m.line}</p>
      </div>

      <div className="flex gap-1.5">
        {MOMENTS.map((_, k) => <span key={k} className={`h-1 rounded-full transition-all ${k === i ? "w-10 bg-white" : k < i ? "w-4 bg-white/50" : "w-4 bg-white/15"}`} />)}
      </div>

      <style>{`
        @keyframes wRise { from { opacity: 0; transform: translateY(18px); filter: blur(6px) } to { opacity: 1; transform: none; filter: none } }
        .w-rise { animation: wRise .7s cubic-bezier(.2,.7,.2,1) both }
        .w-word { opacity: 0; animation: wRise .6s cubic-bezier(.2,.7,.2,1) both }
      `}</style>
    </div>
  );
}
