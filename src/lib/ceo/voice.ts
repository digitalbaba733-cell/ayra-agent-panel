import { create } from "zustand";

import { listenTo, shapeFromSound } from "./avatar/audio-lipsync";
import { clearExpression, express, reactionTo } from "./avatar/expression";
import type { AyraMode, Mood, Viseme } from "./avatar/frame";
import { moodOf } from "./avatar/mood";
import { answer } from "./ayra";
import { nowIso, uid } from "./fmt";
import { play } from "./sound";
import { useCeo } from "./store";

export type Mouth = Viseme;
type AyraState = {
  mode: AyraMode;
  mouth: Mouth;
  /** How what she hears or says feels. */
  mood: Mood;
  /** Counts the sentences she has finished, so she can blink between them. */
  phrase: number;
  /** Counts the times she was cut off, so her body can react at once. */
  cuts: number;
  /** How far her lips are open, 0 (closed) to 1. */
  open: number;
  /** Counts the words she has started to say, so her head can move on each one. */
  beat: number;
  heard: string;
  problem: string;
  /** The Boss asked her to wait: she holds what she was saying until told to continue. */
  held: boolean;
};

export const useAyra = create<AyraState>()(() => ({
  mode: "idle",
  mouth: "closed",
  mood: "neutral",
  phrase: 0,
  cuts: 0,
  open: 0,
  beat: 0,
  heard: "",
  problem: "",
  held: false,
}));

// Browsers load their voices on first ask; asking now means her first reply already has one.
if (typeof window !== "undefined" && "speechSynthesis" in window)
  window.speechSynthesis.getVoices();

/** The part of the browser's speech recognition this app uses; TypeScript ships no types for it. */
type Recognition = {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

let recognition: Recognition | null = null;
let ticker = 0;
let thinking = 0;
let settle = 0;
let turn = 0;
// A real voice recording she is playing, with what releases it.
let playing: { audio: HTMLMediaElement; close: () => void } | null = null;
// What she is saying and how far she has got, so a pause can pick up from the same word.
let saying = { text: "", pos: 0 };
let rest = "";
// The answer she is still working on, kept if the Boss asks her to wait while she thinks.
let pending: (() => void) | null = null;
let last: { open?: (view: string) => void; as?: string } = {};

export type Control = "stop" | "pause" | "continue";
/** A message that is only an order to stop, wait or carry on, typed or spoken. */
export function control(text: string): Control | null {
  const word = text
    .toLowerCase()
    .replace(/[.!,?]/g, " ")
    .replace(/\bayra\b|\bplease\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (/^(stop|stop it|stop talking|be quiet|quiet|enough)$/.test(word)) return "stop";
  if (/^(wait|pause|hold on|one moment|wait a moment|wait a second)$/.test(word)) return "pause";
  if (/^(continue|resume|go on|carry on|go ahead)$/.test(word)) return "continue";
  return null;
}

const LETTER = /\p{L}/u;
const isLetter = (ch: string) => LETTER.test(ch);

/** The lip shape a consonant takes on its way to the next vowel. */
const towards = (vowel?: string): Mouth =>
  vowel === "o" ? "oh" : vowel === "u" || vowel === "w" ? "ou" : "aa";

/** How one letter shapes her lips: which mouth, and how far open (0 to 1). */
function viseme(text: string, pos: number): { mouth: Mouth; open: number } {
  const ch = text.charAt(pos).toLowerCase();
  // An apostrophe is not a sound: "don't" keeps moving into the "t".
  if ((ch === "'" || ch === "’") && isLetter(text.charAt(pos + 1))) return viseme(text, pos + 1);
  // Between two words of one phrase the lips relax but do not shut, as in running speech.
  if (ch === " " && isLetter(text.charAt(pos - 1)) && /[\p{L}\p{N}]/u.test(text.charAt(pos + 1))) {
    const next = /[aeiouw]/i.exec(text.slice(pos + 1, pos + 4))?.[0].toLowerCase();
    return { mouth: towards(next), open: 0.1 };
  }
  if (!ch || /[^a-z0-9]/.test(ch) || /[bmp]/.test(ch)) return { mouth: "closed", open: 0 };
  if (ch === "a") return { mouth: "aa", open: 1 };
  if (ch === "o") return { mouth: "oh", open: 1 };
  if (ch === "u" || ch === "w") return { mouth: "ou", open: 0.7 };
  // "ee" sounds stretch her lips wide rather than dropping her jaw.
  if (ch === "i" || ch === "y") return { mouth: "ih", open: 0.8 };
  if (ch === "e") {
    // A final "e" is mostly silent ("make", "done").
    const silent =
      pos > 1 && !/[a-z]/i.test(text.charAt(pos + 1)) && /[a-z]/i.test(text.charAt(pos - 1));
    return silent ? { mouth: "aa", open: 0.2 } : { mouth: "ee", open: 0.9 };
  }
  if (/[fv]/.test(ch)) return { mouth: "aa", open: 0.12 };
  if (/[sztdnl]/.test(ch)) return { mouth: "ih", open: 0.4 };
  // Any other consonant leans towards the vowel that follows it, lips only part open.
  const next = /[aeiouw]/i.exec(text.slice(pos + 1, pos + 3))?.[0].toLowerCase();
  return { mouth: towards(next), open: 0.3 };
}

/**
 * How long a character takes to say, counted in letters: a voice runs words together, takes a
 * breath at a comma and a longer one at a full stop, and reads a digit out as a whole word.
 */
export function cost(ch: string): number {
  if (isLetter(ch)) return 1;
  if (/\d/.test(ch)) return 3;
  if (/\s/.test(ch)) return 0.6;
  if (/[,;:]/.test(ch)) return 3.5;
  if (/[.?!]/.test(ch)) return 6;
  if (ch === "'" || ch === "’") return 0;
  return 0.5;
}

/** Lips are drawn a touch before the sound, as real lips shape a sound before it is heard. */
const LEAD_MS = 60;

/** Ends a microphone session without acting on anything it heard. */
function cancelListening() {
  const r = recognition;
  if (!r) return;
  recognition = null;
  r.abort();
  if (useAyra.getState().mode === "listening") useAyra.setState({ mode: "idle", heard: "" });
}

/** Cancels everything she has queued or is saying, and shuts her lips at once. */
export function hush() {
  window.clearInterval(ticker);
  window.clearTimeout(thinking);
  window.clearTimeout(settle);
  ticker = 0;
  turn += 1;
  rest = "";
  pending = null;
  playing?.close();
  playing = null;
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  useAyra.setState({ mode: "idle", mouth: "closed", open: 0, held: false });
}

/** Something new is replacing what she was saying: her body reacts to being cut off. */
function cutShort() {
  if (useAyra.getState().mode === "speaking") useAyra.setState((s) => ({ cuts: s.cuts + 1 }));
}

/** The short, visible moment after she is cut off, before she rests. */
function cutOff() {
  window.clearTimeout(settle);
  useAyra.setState((s) => ({ mode: "interrupted", mouth: "closed", open: 0, cuts: s.cuts + 1 }));
  settle = window.setTimeout(() => {
    if (useAyra.getState().mode === "interrupted") useAyra.setState({ mode: "idle" });
  }, 900);
}

/** STOP: her voice and lips stop at once, and what she was saying is dropped. */
export function stopAyra() {
  clearExpression();
  cancelListening();
  const { mode, held } = useAyra.getState();
  hush();
  if (mode === "speaking" || mode === "thinking" || held) cutOff();
}

/** WAIT / PAUSE: she falls silent mid-sentence, or holds an answer she is still thinking about. */
export function pauseAyra() {
  clearExpression();
  const { mode } = useAyra.getState();
  if (mode === "speaking") {
    window.clearInterval(ticker);
    ticker = 0;
    let held = true;
    if (playing) playing.audio.pause();
    else {
      let from = Math.min(saying.pos, saying.text.length);
      while (from > 0 && /[\p{L}\p{N}'’]/u.test(saying.text.charAt(from - 1))) from -= 1;
      rest = saying.text.slice(from).trim();
      held = rest.length > 0;
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    }
    useAyra.setState({ held });
    cutOff();
  } else if (mode === "thinking" && pending) {
    window.clearTimeout(thinking);
    useAyra.setState({ held: true });
    cutOff();
  }
}

/** CONTINUE: she picks up from the word she stopped on, or finishes the answer she held. */
export function resumeAyra() {
  if (!useAyra.getState().held) return;
  window.clearTimeout(settle);
  const left = rest;
  const job = pending;
  if (playing) {
    useAyra.setState({ held: false });
    follow(playing.audio);
  } else if (left) speak(left, useAyra.getState().mood);
  else if (job) {
    useAyra.setState({ mode: "thinking", held: false });
    thinking = window.setTimeout(job, 200);
  } else useAyra.setState({ mode: "idle", held: false });
}

/**
 * SPOKEN INTERRUPTION: the Boss started talking over her. She stops at once, keeps the rest of
 * her sentence, and listens. "Stop" drops it, "wait" keeps it, "continue" or silence (a noise,
 * not him) carries on, and anything else is a new question that replaces it.
 */
export function bargeIn() {
  if (useAyra.getState().mode !== "speaking") return;
  pauseAyra();
  hear(
    (text) => tellAyra(text, last.open, last.as),
    () => {
      useAyra.setState({ problem: "" });
      resumeAyra();
    },
  );
}

/**
 * INTERRUPT: while she talks aloud, the microphone (only if the Boss has already allowed it) is
 * watched for his voice. The moment he speaks she stops and listens. Her own voice coming back
 * through the speakers is measured first, so it does not count as him.
 */
async function watchForBoss(mine: number) {
  try {
    const allowed = await navigator.permissions.query({ name: "microphone" as PermissionName });
    if (allowed.state !== "granted" || ticker !== mine) return;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
    const audio = new AudioContext();
    const meter = audio.createAnalyser();
    meter.fftSize = 1024;
    audio.createMediaStreamSource(stream).connect(meter);
    const wave = new Float32Array(meter.fftSize);
    const began = performance.now();
    let floor = 0;
    let loud = 0;
    const end = () => {
      window.clearInterval(poll);
      for (const track of stream.getTracks()) track.stop();
      void audio.close();
    };
    const poll = window.setInterval(() => {
      if (ticker !== mine) return end();
      meter.getFloatTimeDomainData(wave);
      let sum = 0;
      for (const v of wave) sum += v * v;
      const level = Math.sqrt(sum / wave.length);
      // The first moments tell how much of her own voice the microphone picks up.
      if (performance.now() - began < 700) {
        floor = Math.max(floor, level);
        return;
      }
      loud = level > Math.max(0.06, floor * 3) ? loud + 50 : Math.max(0, loud - 25);
      if (loud >= 200) {
        end();
        bargeIn();
      }
    }, 50);
  } catch {
    // No microphone, or no permission to ask: the Stop button and the mic button still interrupt.
  }
}

/**
 * Moves AYRA's lips through the text, and speaks it aloud when her voice is on. `context` is the
 * feeling of the conversation, used when her own words carry none.
 */
export function speak(text: string, context: Mood = "neutral") {
  hush();
  let anchor = { pos: 0, at: performance.now() };
  let aloud = false;
  // Her lips wait for the voice to start, then follow it word by word.
  let started = true;
  let wordEnd = Infinity;
  // No two words open the same amount, so her talk never looks like a loop.
  let weight = 1;
  let lastWord = -1;
  // Letters a second; corrected as the voice shows its real pace.
  let rate = 15;
  const done = () => {
    // A voice that was cut off reports its end late; by then she may be saying something else.
    if (ticker !== mine) return;
    window.clearInterval(ticker);
    ticker = 0;
    useAyra.setState({ mode: "idle", mouth: "closed", open: 0 });
  };
  const own = moodOf(text);
  useAyra.setState({ mode: "speaking", mood: own === "neutral" ? context : own });
  let sentences = 0;
  if (useCeo.getState().prefs.voice && "speechSynthesis" in window) {
    const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith("en"));
    const voice =
      voices.find((v) => /female|samantha|zira|heera|aria|jenny|neerja/i.test(v.name)) ??
      voices.find((v) => v.lang === "en-IN") ??
      voices[0];
    if (voice) {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      u.pitch = 1.08;
      u.onstart = () => {
        started = true;
        anchor = { pos: 0, at: performance.now() };
      };
      u.onboundary = (e) => {
        // Sentence marks carry no word; only words move her lips.
        if (e.name && e.name !== "word") return;
        const at = performance.now();
        started = true;
        // The voice's real pace, learnt only from words said in one breath: a pause is not pace.
        const said = text.slice(anchor.pos, e.charIndex);
        if (e.charIndex > anchor.pos && at - anchor.at > 60 && !/[,;:.?!\d]/.test(said)) {
          let units = 0;
          for (const ch of said) units += cost(ch);
          const heard = (units / (at - anchor.at)) * 1000;
          rate = Math.max(9, Math.min(22, rate * 0.6 + heard * 0.4));
        }
        anchor = { pos: e.charIndex, at };
        // Lips never run ahead of the word being spoken.
        const gap = text.slice(e.charIndex).search(/[^\p{L}\p{N}'’]/u);
        wordEnd = gap < 0 ? text.length : e.charIndex + gap;
      };
      u.onend = done;
      u.onerror = () => {
        if (aloud) done();
      };
      aloud = true;
      started = false;
      window.speechSynthesis.speak(u);
      window.setTimeout(() => void watchForBoss(mine), 0);
      // A browser that never reports the start still gets moving lips.
      window.setTimeout(() => {
        if (!started && ticker === mine) {
          started = true;
          anchor = { pos: 0, at: performance.now() };
        }
      }, 700);
    }
  }
  const mine = (ticker = window.setInterval(() => {
    if (!started) return;
    const clock = performance.now();
    // Walk on from the last word the voice reported, at its pace, pauses included.
    let budget = ((clock - anchor.at + LEAD_MS) / 1000) * rate;
    let pos = anchor.pos;
    while (pos < text.length && budget >= cost(text.charAt(pos))) {
      budget -= cost(text.charAt(pos));
      pos += 1;
    }
    if (!aloud && pos >= text.length) {
      done();
      return;
    }
    // The voice is still on a word her lips have finished (a number read out in full, or a
    // browser that reports no words): they keep moving until the voice moves on or ends.
    const word = wordEnd === Infinity ? "" : text.slice(anchor.pos, wordEnd);
    const digits = word.replace(/\D/g, "").length;
    const still =
      aloud &&
      (wordEnd === Infinity
        ? pos >= text.length
        : pos >= wordEnd && digits > 0 && clock - anchor.at < digits * 650);
    if (aloud) pos = Math.min(pos, wordEnd);
    saying = { text, pos };
    const v = still
      ? { mouth: "aa" as Mouth, open: 0.25 + 0.45 * Math.abs(Math.sin(clock / 110)) }
      : viseme(text, pos);
    // Each new word gets its own weight and a small beat of her head.
    let from = pos;
    while (from > 0 && /[\p{L}\p{N}'’]/u.test(text.charAt(from - 1))) from -= 1;
    const fresh = v.open > 0 && from !== lastWord && /[\p{L}\p{N}]/u.test(text.charAt(pos));
    if (fresh) {
      lastWord = from;
      weight = 0.75 + Math.random() * 0.25;
    }
    // A blink between sentences, as people do.
    const ended = (text.slice(0, pos).match(/[.?!](?=\s)/g) ?? []).length;
    if (ended > sentences) {
      sentences = ended;
      useAyra.setState((s) => ({ phrase: s.phrase + 1 }));
    }
    const open = Math.round(v.open * weight * 20) / 20;
    const now = useAyra.getState();
    if (!fresh && now.mouth === v.mouth && now.open === open) return;
    useAyra.setState(
      fresh ? { mouth: v.mouth, open, beat: now.beat + 1 } : { mouth: v.mouth, open },
    );
  }, 30));
  // If the voice never finishes (a stuck browser), she still stops.
  if (aloud) {
    const limit = (text.length / 8) * 1000 + 4000;
    window.setTimeout(() => ticker === mine && done(), limit);
  }
}

/** Plays the recording her lips are following. */
function follow(audio: HTMLMediaElement) {
  useAyra.setState({ mode: "speaking" });
  void audio.play().catch(() => hush());
}

/**
 * The door for a real voice (a recording or a stream from a voice service or a Rust engine):
 * her lips and jaw follow the actual sound. STOP, WAIT and CONTINUE work on it too. Nothing in
 * the app sends her one yet.
 */
export function speakAudio(audio: HTMLMediaElement, words = "") {
  hush();
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.35;
  const node = context.createMediaElementSource(audio);
  node.connect(analyser);
  analyser.connect(context.destination);
  const read = listenTo(analyser);
  const done = () => {
    if (playing?.audio === audio) hush();
  };
  audio.addEventListener("ended", done);
  audio.addEventListener("error", done);
  playing = {
    audio,
    close: () => {
      audio.removeEventListener("ended", done);
      audio.removeEventListener("error", done);
      audio.pause();
      node.disconnect();
      void context.close();
    },
  };
  useAyra.setState({ mood: moodOf(words) });
  const meter = () => {
    ticker = window.setInterval(() => {
      const { mouth, open } = shapeFromSound(read());
      const now = useAyra.getState();
      if (now.mouth === mouth && Math.abs(now.open - open) < 0.04) return;
      const fresh = now.open === 0 && open > 0;
      useAyra.setState({ mouth, open, beat: fresh ? now.beat + 1 : now.beat });
    }, 30);
  };
  audio.addEventListener("playing", () => {
    if (playing?.audio !== audio) return;
    window.clearInterval(ticker);
    meter();
  });
  void context.resume();
  follow(audio);
}

/** One sentence from the Boss: AYRA carries it out, replies, and may point at a page. */
export function tellAyra(text: string, open?: (view: string) => void, as?: string) {
  const said = text.trim();
  if (!said) return;
  last = { ...(open ? { open } : {}), ...(as ? { as } : {}) };
  // An order to stop, wait or carry on is obeyed at once and is not a question for her.
  const order = control(said);
  if (order) {
    if (order === "stop") stopAyra();
    else if (order === "pause") pauseAyra();
    else resumeAyra();
    return;
  }
  cancelListening();
  cutShort();
  hush();
  // Her face answers the Boss before her words do.
  clearExpression();
  const feeling = reactionTo(said);
  if (feeling) express(feeling, 0.9, true);
  const partner = as ?? "ayra";
  const mine = turn;
  const add = (who: "boss" | "ayra", line: string, view?: string) =>
    useCeo.getState().quiet((s) => {
      s.chat.push({
        id: uid(),
        who,
        text: line,
        at: nowIso(),
        with: partner,
        ...(view ? { view } : {}),
      });
      s.chat = s.chat.slice(-200);
    });
  add("boss", said);
  useAyra.setState({ mode: "thinking", mood: moodOf(said), heard: "", problem: "" });
  const reply = () => {
    pending = null;
    const { reply, view } = answer(said);
    add("ayra", reply, view);
    // The Boss moved on while she worked: keep the reply, but don't talk over him.
    if (mine !== turn) return;
    play("good");
    speak(reply, moodOf(said));
    if (view) open?.(view);
  };
  pending = reply;
  // Just long enough for the Boss to see her take it in.
  thinking = window.setTimeout(reply, 350);
}

export function stopListening() {
  recognition?.stop();
}

/** Listens once and hands over what was said, or reports that nothing was. */
export function hear(done: (text: string) => void, nothing?: () => void) {
  const w = window as unknown as Record<string, (new () => Recognition) | undefined>;
  const Ctor = w["SpeechRecognition"] ?? w["webkitSpeechRecognition"];
  // While she is waiting, listening must not throw away what she held: "continue" may follow.
  if (!useAyra.getState().held) {
    cutShort();
    hush();
  }
  if (!Ctor) {
    useAyra.setState({
      problem: "This browser can't listen. Try Chrome or Edge, or type instead.",
    });
    return;
  }
  let finalText = "";
  let failed = false;
  cancelListening();
  const r = new Ctor();
  recognition = r;
  r.lang = "en-IN";
  r.interimResults = true;
  r.onresult = (e) => {
    finalText = Array.from(e.results)
      .map((x) => x[0]?.transcript ?? "")
      .join(" ");
    if (recognition === r) useAyra.setState({ heard: finalText, mood: moodOf(finalText) });
  };
  r.onerror = (e) => {
    // A session we cancelled ourselves has nothing to report.
    if (recognition !== r || e.error === "aborted") return;
    failed = true;
    const blocked = e.error === "not-allowed" || e.error === "service-not-allowed";
    useAyra.setState({
      problem: blocked
        ? "The microphone is blocked. Allow it in your browser, or open the panel in its own tab."
        : e.error === "no-speech"
          ? "I didn't hear anything. Tap the microphone and try again."
          : "I couldn't listen just now. Try again, or type instead.",
    });
  };
  r.onend = () => {
    if (recognition !== r) return;
    recognition = null;
    if (useAyra.getState().mode === "listening") useAyra.setState({ mode: "idle", heard: "" });
    if (!failed && finalText) done(finalText);
    else nothing?.();
  };
  window.clearTimeout(settle);
  useAyra.setState({ mode: "listening", mood: "neutral", heard: "", problem: "" });
  try {
    r.start();
  } catch {
    useAyra.setState({
      mode: "idle",
      problem: "I couldn't start listening. Try again, or type instead.",
    });
  }
}

export function listen(open?: (view: string) => void, as?: string) {
  last = { ...(open ? { open } : {}), ...(as ? { as } : {}) };
  hear((text) => tellAyra(text, open, as));
}
