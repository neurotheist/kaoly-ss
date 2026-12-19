"use client";

// Interactive phone call with Brévane's Reception agent: the phone speaks (French speech synthesis),
// listens (browser speech recognition), and the agent asks up to 3 questions. Typing works as a fallback.
import { useEffect, useRef, useState } from "react";
import { Bot, Mic, PhoneOff, Send } from "lucide-react";
import { GREETING } from "@/lib/call";
import { bestVoice, frenchVoices, saveVoice, speakNatural } from "@/lib/voice";

type SR = {
  lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; abort: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
};
type Turn = { who: "ai" | "client"; text: string };
type Phase = "speaking" | "listening" | "thinking" | "idle";

export function Call({ onDone, onHangUp }: { onDone: (jobId: string) => void; onHangUp: () => void }) {
  const [turns, setTurns] = useState<Turn[]>([{ who: "ai", text: GREETING }]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [heard, setHeard] = useState("");
  const [typed, setTyped] = useState("");
  const [err, setErr] = useState("");
  const [secs, setSecs] = useState(0);
  const [voices, setVoices] = useState<{ name: string; local: boolean }[]>([]);
  const [voice, setVoice] = useState("");
  useEffect(() => {
    const load = () => { setVoices(frenchVoices().map((v) => ({ name: v.name, local: v.localService }))); setVoice(bestVoice()?.name ?? ""); };
    load();
    window.speechSynthesis?.addEventListener?.("voiceschanged", load);
    return () => window.speechSynthesis?.removeEventListener?.("voiceschanged", load);
  }, []);
  const jobId = useRef<string | null>(null);
  const rec = useRef<SR | null>(null);
  const finalText = useRef("");
  const ended = useRef(false);
  const busy = useRef(false);
  const sendRef = useRef<(t: string) => void>(() => {});

  useEffect(() => {
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  function listen() {
    if (ended.current) return;
    const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) { setPhase("idle"); setErr("Mic not available in this browser: answer in writing."); return; }
    const r = new Ctor();
    r.lang = "fr-FR"; r.continuous = false; r.interimResults = true;
    finalText.current = "";
    r.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) finalText.current += e.results[i][0].transcript + " ";
        else interim += e.results[i][0].transcript;
      }
      setHeard((finalText.current + interim).trim());
    };
    r.onerror = (e) => { if (e.error !== "no-speech" && e.error !== "aborted") setErr(e.error === "not-allowed" ? "Mic blocked: allow it, or answer in writing." : `Mic: ${e.error}`); };
    r.onend = () => {
      const t = finalText.current.trim();
      if (t) sendRef.current(t);
      else if (!ended.current && !busy.current) setPhase("idle");
    };
    rec.current = r;
    setHeard("");
    setPhase("listening");
    try { r.start(); } catch { setPhase("idle"); }
  }

  function speak(text: string) {
    if (ended.current) return;
    setPhase("speaking");
    speakNatural(text, () => listen());
  }

  async function send(text: string) {
    if (busy.current || ended.current) return;
    busy.current = true;
    rec.current?.abort();
    setTurns((t) => [...t, { who: "client", text }]);
    setHeard(""); setTyped(""); setPhase("thinking"); setErr("");
    try {
      const r = await fetch("/api/call", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: jobId.current, text }) });
      const j = (await r.json()) as { jobId?: string; reply?: string; done?: boolean; error?: string };
      if (!r.ok || !j.reply) throw new Error(j.error ?? "error");
      jobId.current = j.jobId!;
      setTurns((t) => [...t, { who: "ai", text: j.reply! }]);
      busy.current = false;
      if (j.done) {
        ended.current = true;
        setPhase("speaking");
        speakNatural(j.reply, () => onDone(j.jobId!));
      } else speak(j.reply);
    } catch {
      busy.current = false;
      setPhase("idle");
      setErr("The line dropped. Repeat or type your answer.");
    }
  }
  useEffect(() => { sendRef.current = send; });

  function hangUp() {
    ended.current = true;
    rec.current?.abort();
    window.speechSynthesis?.cancel();
    onHangUp();
  }

  // the greeting is spoken from the tap that opened the call (required by phones to allow audio)
  useEffect(() => {
    ended.current = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- start the call once when it opens
    speak(GREETING);
    return () => { ended.current = true; rec.current?.abort(); window.speechSynthesis?.cancel(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once when the call opens
  }, []);

  const label = { speaking: "Assistant speaking…", listening: "Listening…", thinking: "…", idle: "Tap the mic to answer" }[phase];
  return (
    <div className="flex h-[calc(100dvh-110px)] min-h-[560px] flex-col bg-gradient-to-br from-[#0c1a33] via-[#1c2a6b] to-[#4a3ecb] text-white">
      <div className="flex flex-col items-center pt-8 pb-3">
        <div className={`relative grid h-24 w-24 place-items-center rounded-full bg-gradient-to-br from-[#45a6f2] to-[#8f5cf0] shadow-[0_0_60px_rgba(126,200,255,.45)] transition-transform duration-500 ${phase === "speaking" ? "scale-110" : ""}`}><Bot size={40} />{(phase === "speaking" || phase === "listening") && <><span className="absolute inset-0 animate-ping rounded-full bg-sky-300/30" /><span className="absolute -inset-3 animate-pulse rounded-full border border-white/20" /></>}</div>
        <div className="mt-4 text-2xl font-medium tracking-tight">Brévane assistance</div>
        <div className="text-xs text-white/60">{String(Math.floor(secs / 60)).padStart(2, "0")}:{String(secs % 60).padStart(2, "0")} · {label}</div>
        {voices.length > 1 && (
          <label className="mt-2 flex items-center gap-1.5 text-[11px] text-white/60">Voice
            <select value={voice} onChange={(e) => { saveVoice(e.target.value); setVoice(e.target.value); }} className="max-w-48 rounded bg-white/10 px-1.5 py-0.5 text-white">
              {voices.map((v) => <option key={v.name} value={v.name} className="text-slate-900">{v.name.replace(/Microsoft |Google /, "")}</option>)}
            </select>
          </label>
        )}
      </div>
      <div className="mx-auto w-full max-w-2xl flex-1 space-y-3 overflow-y-auto px-4">
        {turns.map((t, i) => (
          <div key={i} className={`type-in flex ${t.who === "client" ? "justify-end" : ""}`}>
            <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-base ${t.who === "client" ? "bg-white text-[#1c1b4b]" : "bg-white/12 backdrop-blur"}`}>{t.text}</div>
          </div>
        ))}
        {heard && <div className="flex justify-end"><div className="max-w-[85%] rounded-2xl bg-white/40 px-4 py-2.5 text-base italic">{heard}</div></div>}
      </div>
      {err && <p className="px-4 pt-2 text-center text-xs text-amber-200">{err}</p>}
      <div className="mx-auto w-full max-w-2xl space-y-3 px-4 pt-3 pb-8">
        <form onSubmit={(e) => { e.preventDefault(); if (typed.trim()) send(typed.trim()); }} className="flex gap-2">
          <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="or type your answer…" className="min-w-0 flex-1 rounded-full bg-white/10 px-4 py-2.5 text-sm placeholder:text-white/40 focus:outline-none" />
          <button type="submit" className="grid h-10 w-10 place-items-center rounded-full bg-white/15" aria-label="Send"><Send size={16} /></button>
        </form>
        <div className="flex items-center justify-center gap-8">
          <button type="button" onClick={() => (phase === "listening" ? rec.current?.stop() : listen())} disabled={phase === "thinking" || phase === "speaking"}
            className={`grid h-16 w-16 place-items-center rounded-full transition active:scale-95 disabled:opacity-40 ${phase === "listening" ? "bg-white text-[#4a3ecb] shadow-[0_0_40px_rgba(255,255,255,.5)]" : "bg-white/15"}`} aria-label="Micro"><Mic size={26} /></button>
          <button type="button" onClick={hangUp} className="grid h-16 w-16 place-items-center rounded-full bg-red-500" aria-label="Hang up"><PhoneOff size={26} /></button>
        </div>
      </div>
    </div>
  );
}
