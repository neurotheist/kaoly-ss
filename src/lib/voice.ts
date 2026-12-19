"use client";
// Free, on-device French voice: picks the most natural voice the browser offers (neural / enhanced first),
// speaks sentence by sentence with short pauses, and remembers the voice chosen in the call screen.

const PREFER: RegExp[] = [
  /(Denise|Vivienne|Eloise|Henri|Remy|Rémy).*(Natural|Online)/i, // Microsoft neural voices (Edge, Windows 11)
  /Natural|Neural|Online/i,
  /Google.*fran/i, // Chrome
  /(Audrey|Am[ée]lie|Marie|Thomas|Aurélie).*(Premium|Enhanced|Améliorée)/i, // Apple enhanced voices
  /Premium|Enhanced|Améliorée/i,
  /Audrey|Am[ée]lie|Marie|Thomas/i,
];
const KEY = "brevane-voice";

export function frenchVoices(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !window.speechSynthesis) return [];
  return window.speechSynthesis.getVoices().filter((v) => v.lang?.toLowerCase().startsWith("fr"));
}

export function bestVoice(): SpeechSynthesisVoice | null {
  const vs = frenchVoices();
  const saved = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
  const chosen = saved ? vs.find((v) => v.name === saved) : undefined;
  if (chosen) return chosen;
  for (const r of PREFER) { const v = vs.find((x) => r.test(x.name) && x.lang.toLowerCase() === "fr-fr") ?? vs.find((x) => r.test(x.name)); if (v) return v; }
  return vs.find((v) => v.lang.toLowerCase() === "fr-fr") ?? vs[0] ?? null;
}

export const saveVoice = (name: string) => localStorage.setItem(KEY, name);

/** Speaks the text sentence by sentence (shorter utterances sound less flat and never get cut on phones). */
export function speakNatural(text: string, onEnd: () => void) {
  const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
  if (!synth) { onEnd(); return; }
  synth.cancel();
  const voice = bestVoice();
  const parts = text.replace(/\s+/g, " ").match(/[^.!?…]+[.!?…]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [text];
  let finished = false;
  const done = () => { if (!finished) { finished = true; onEnd(); } };
  parts.forEach((p, i) => {
    const u = new SpeechSynthesisUtterance(p);
    u.lang = "fr-FR";
    if (voice) u.voice = voice;
    u.rate = voice && /Natural|Online|Neural/i.test(voice.name) ? 1.0 : 0.97;
    u.pitch = 1.0;
    if (i === parts.length - 1) { u.onend = done; u.onerror = done; }
    synth.speak(u);
  });
  // some phones never fire onend: carry on after the expected duration
  setTimeout(done, 1800 + text.split(" ").length * 400 + parts.length * 250);
}
