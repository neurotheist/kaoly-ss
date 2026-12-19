"use client";

// Push-to-talk voice capture using the phone's built-in speech recognition (French).
// Falls back to typing when the browser has no speech API.
import { useEffect, useRef, useState } from "react";
import { Keyboard, Mic, Send, Square } from "lucide-react";

type SR = {
  lang: string; continuous: boolean; interimResults: boolean;
  start: () => void; stop: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
};

export type Example = string | { text: string; send: string };

export function Voice({ onSend, examples = [], busy = false, label = "Hold to talk" }: { onSend: (text: string) => void; examples?: Example[]; busy?: boolean; label?: string }) {
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(true);
  const [typing, setTyping] = useState(false);
  const [err, setErr] = useState("");
  const rec = useRef<SR | null>(null);
  // an example is shown in English; the French original is what the engine receives
  const fromExample = useRef<{ text: string; send: string } | null>(null);
  const finalText = useRef("");

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- feature detection on mount
      setSupported(false);
      setTyping(true);
      return;
    }
    const r = new Ctor();
    r.lang = "fr-FR";
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText.current += res[0].transcript + " ";
        else interim += res[0].transcript;
      }
      setText((finalText.current + interim).trim());
    };
    r.onend = () => setListening(false);
    r.onerror = (e) => {
      setErr(e.error === "not-allowed" ? "Microphone blocked: allow it in the browser settings." : `Speech error: ${e.error}`);
      setListening(false);
    };
    rec.current = r;
  }, []);

  function toggle() {
    setErr("");
    if (!rec.current) return;
    if (listening) {
      rec.current.stop();
      setListening(false);
    } else {
      finalText.current = text ? text + " " : "";
      rec.current.start();
      setListening(true);
    }
  }

  function send() {
    if (!text.trim() || busy) return;
    rec.current?.stop();
    const ex = fromExample.current;
    onSend(ex && ex.text === text.trim() ? ex.send : text.trim());
    fromExample.current = null;
    setText("");
    finalText.current = "";
  }

  return (
    <div className="space-y-4">
      <div className="min-h-[96px] rounded-2xl border border-slate-200 bg-white p-5 text-lg leading-relaxed text-slate-800">
        {typing ? (
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} placeholder="Type or dictate your message…" className="w-full resize-none bg-transparent outline-none" />
        ) : text ? (
          <p>{text}{listening && <span className="ml-1 inline-block h-4 w-1.5 animate-pulse rounded bg-sky-500 align-middle" />}</p>
        ) : (
          <p className="text-slate-400">{listening ? "Listening…" : "Tap the mic and speak."}</p>
        )}
      </div>

      <div className="flex items-center justify-center gap-4">
        {supported && (
          <button onClick={() => setTyping((t) => !t)} className="grid h-12 w-12 place-items-center rounded-full border border-slate-200 bg-white text-slate-500" title="Type instead">
            <Keyboard size={18} />
          </button>
        )}
        {supported && (
          <button
            onClick={toggle}
            disabled={busy}
            className={`relative grid h-24 w-24 place-items-center rounded-full text-white shadow-xl transition active:scale-95 disabled:opacity-50 ${listening ? "bg-red-500 shadow-red-500/40" : "bg-gradient-to-br from-[#45a6f2] to-[#5a4ee6] shadow-sky-600/40 hover:scale-105"}`}
          >
            {listening && <span className="absolute inset-0 animate-ping rounded-full bg-red-400/40" />}
            {listening ? <Square size={30} fill="currentColor" /> : <Mic size={36} />}
          </button>
        )}
        <button onClick={send} disabled={!text.trim() || busy} className="grid h-12 w-12 place-items-center rounded-full bg-slate-900 text-white disabled:opacity-30" title="Send">
          <Send size={18} />
        </button>
      </div>
      <p className="text-center text-xs text-slate-500">{err || (listening ? "Tap ■ to stop, then send" : label)}</p>

      {examples.length > 0 && (
        <details className="text-xs text-slate-500">
          <summary className="cursor-pointer text-center">Try an example (if the mic does not work)</summary>
          <div className="mt-2 space-y-1.5">
            {examples.map((e) => {
              const ex = typeof e === "string" ? { text: e, send: e } : e;
              return (
                <button key={ex.text} onClick={() => { fromExample.current = ex; setText(ex.text); }} className="block w-full rounded-lg border border-slate-200 bg-white p-2 text-left transition hover:border-sky-300 hover:bg-sky-50/50">
                  {ex.text}
                </button>
              );
            })}
          </div>
        </details>
      )}
    </div>
  );
}
