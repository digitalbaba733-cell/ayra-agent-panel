import { describe, expect, it } from "vitest";

import { shapeFromSound } from "@/lib/ceo/avatar/audio-lipsync";
import type { AvatarFrame } from "@/lib/ceo/avatar/frame";
import { moodOf } from "@/lib/ceo/avatar/mood";
import { missingParts, toVrm, VRM_BONES, VRM_EXPRESSIONS } from "@/lib/ceo/avatar/vrm-map";

const frame: AvatarFrame = {
  mode: "speaking",
  mood: "neutral",
  viseme: "ou",
  open: 0.7,
  blink: 1,
  look: { x: 0, y: 0 },
  face: { happy: 0, relaxed: 0, sad: 0, surprised: 0 },
  head: { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, scale: 1 },
  breath: 0,
  shoulders: 0,
};

describe("lips from real sound", () => {
  it("shuts them in silence and opens them further for a louder voice", () => {
    const sound = { low: 0.6, mid: 0.3, high: 0.1 };
    expect(shapeFromSound({ ...sound, rms: 0.001 })).toEqual({ mouth: "closed", open: 0 });
    expect(shapeFromSound({ ...sound, rms: 0.15 }).open).toBeGreaterThan(
      shapeFromSound({ ...sound, rms: 0.04 }).open,
    );
  });
});

describe("the feeling of what is said", () => {
  it("tells good news, an apology and a problem apart", () => {
    expect(moodOf("Thank you, great job")).toBe("warm");
    expect(moodOf("Sorry, I can't do that")).toBe("sorry");
    expect(moodOf("We have an urgent problem")).toBe("concern");
  });
});

describe("driving a VRM model", () => {
  it("moves only the mouth shape being said, and shuts the eyes on a blink", () => {
    const { expressions } = toVrm(frame);
    expect(expressions).toMatchObject({ ou: 0.7, aa: 0, ih: 0, ee: 0, oh: 0, blink: 1 });
  });
  it("names what a model lacks", () => {
    const missing = missingParts({
      bones: VRM_BONES.needed.filter((b) => b !== "neck"),
      expressions: VRM_EXPRESSIONS.filter((e) => e !== "ih"),
    });
    expect(missing).toEqual({ bones: ["neck"], expressions: ["ih"] });
  });
});
