import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { express, useExpression } from "@/lib/ceo/avatar/expression";
import { useCeo } from "@/lib/ceo/store";
import {
  bargeIn,
  hush,
  pauseAyra,
  speak,
  speakAudio,
  stopAyra,
  tellAyra,
  useAyra,
} from "@/lib/ceo/voice";

const line = "I can open any of my modules for you, or brief you. Everything else comes later.";
const state = () => useAyra.getState();
const said = () => useCeo.getState().chat.filter((l) => l.who === "ayra").length;

/** A microphone that hears whatever the test says. */
let mic: FakeMic | null = null;
const openMic = (opened: FakeMic) => {
  mic = opened;
};
class FakeMic {
  onresult: ((e: { results: { transcript: string }[][] }) => void) | null = null;
  onerror: (() => void) | null = null;
  onend: (() => void) | null = null;
  start() {
    openMic(this);
  }
  stop() {}
  abort() {}
  say(text: string) {
    if (text) this.onresult?.({ results: [[{ transcript: text }]] });
    this.onend?.();
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("SpeechRecognition", FakeMic);
});
afterEach(() => {
  hush();
  useCeo.getState().reset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const talk = () => {
  speak(line);
  vi.advanceTimersByTime(600);
  expect(state().mode).toBe("speaking");
};

describe("AYRA's voice orders", () => {
  it("STOP shuts her lips at once and drops the rest", () => {
    talk();
    tellAyra("stop");
    expect(state()).toMatchObject({ mode: "interrupted", mouth: "closed", open: 0, held: false });
    vi.advanceTimersByTime(1000);
    tellAyra("continue");
    expect(state().mode).toBe("idle");
  });

  it("STOP while she is thinking means she never answers", () => {
    tellAyra("brief me");
    tellAyra("stop");
    vi.advanceTimersByTime(5000);
    expect(said()).toBe(0);
  });

  it("WAIT holds her sentence and CONTINUE carries on", () => {
    talk();
    tellAyra("wait");
    vi.advanceTimersByTime(3000);
    expect(state()).toMatchObject({ mode: "idle", mouth: "closed", held: true });
    tellAyra("continue");
    expect(state()).toMatchObject({ mode: "speaking", held: false });
  });

  it("talking over her stops her at once and listens", () => {
    talk();
    bargeIn();
    expect(state()).toMatchObject({ mode: "listening", mouth: "closed", held: true });
  });

  it("a spoken WAIT over her keeps the sentence", () => {
    talk();
    bargeIn();
    mic?.say("wait");
    expect(state().held).toBe(true);
    expect(state().mode).not.toBe("speaking");
  });

  it("a noise that says nothing lets her carry on", () => {
    talk();
    bargeIn();
    mic?.say("");
    expect(state().mode).toBe("speaking");
  });

  it("a typed message while the microphone is open is not overtaken by it", () => {
    talk();
    bargeIn();
    const open = mic;
    tellAyra("brief me");
    open?.say("");
    expect(state().mode).toBe("thinking");
  });

  it("STOP, WAIT and CONTINUE act on a real recording too", () => {
    const node = { connect: vi.fn(), disconnect: vi.fn() };
    vi.stubGlobal(
      "AudioContext",
      class {
        sampleRate = 48000;
        destination = {};
        createAnalyser = () => ({ ...node, fftSize: 1024, frequencyBinCount: 512, context: this });
        createMediaElementSource = () => node;
        resume = async () => {};
        close = async () => {};
      },
    );
    const audio = document.createElement("audio");
    const play = vi.spyOn(audio, "play").mockResolvedValue();
    const pause = vi.spyOn(audio, "pause").mockImplementation(() => {});
    speakAudio(audio);
    tellAyra("wait");
    expect(pause).toHaveBeenCalledTimes(1);
    tellAyra("continue");
    expect(play).toHaveBeenCalledTimes(2);
    stopAyra();
    expect(pause).toHaveBeenCalledTimes(2);
    expect(state()).toMatchObject({ mouth: "closed", held: false });
  });

  it("pausing when she is not talking does nothing", () => {
    pauseAyra();
    expect(state()).toMatchObject({ mode: "idle", held: false });
  });
});

describe("her expressions", () => {
  it("drops the expression she is showing when told to stop", () => {
    express("laugh");
    stopAyra();
    expect(useExpression.getState().id).toBeNull();
  });
  it("never lets her own reaction take over one the Boss picked", () => {
    express("sad");
    express("laugh", 1, true);
    expect(useExpression.getState().id).toBe("sad");
  });
});
