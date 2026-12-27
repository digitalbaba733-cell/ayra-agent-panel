/**
 * The language every AYRA body understands. The voice side says what she is doing, the figure
 * turns that into one AvatarFrame per screen frame, and a body (her portrait today, a VRM model
 * later) only draws it. A Rust voice or brain plugs in at the same seam: see docs/ayra-avatar.md.
 */
import type { FaceChannels } from "./expression";

export type AyraMode = "idle" | "listening" | "thinking" | "speaking" | "interrupted";

/** The five VRM mouth shapes, and lips at rest. */
export type Viseme = "closed" | "aa" | "ih" | "ou" | "ee" | "oh";

/** How what is being said feels, which colours her face and head. */
export type Mood = "neutral" | "warm" | "sorry" | "concern" | "curious";

export type HeadPose = {
  /** Degrees. Positive yaw turns to the screen's right, positive pitch lifts her chin. */
  yaw: number;
  pitch: number;
  /** Degrees, clockwise on screen. */
  roll: number;
  /** Shift, in percent of her width and height. */
  x: number;
  y: number;
  scale: number;
};

export type AvatarFrame = {
  mode: AyraMode;
  mood: Mood;
  viseme: Viseme;
  /** How far her mouth and jaw are open, 0 to 1. */
  open: number;
  /** 0 open, 1 shut. */
  blink: number;
  /** Where her eyes point, -1 to 1: right and down are positive. */
  look: { x: number; y: number };
  face: { happy: number; relaxed: number; sad: number; surprised: number; angry?: number };
  /** The finer face her expressions move; a body without these parts ignores it. */
  detail?: FaceChannels;
  head: HeadPose;
  /** -1 (breathed out) to 1 (breathed in). */
  breath: number;
  /** Shoulder lift, about -1 to 1. */
  shoulders: number;
};
