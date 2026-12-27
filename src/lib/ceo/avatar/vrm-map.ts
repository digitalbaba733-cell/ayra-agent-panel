/**
 * How one AvatarFrame drives a VRM 1.0 model. Pure data, so it can be tested without a model and
 * copied into another engine. docs/ayra-avatar.md explains it in words.
 */
import type { AvatarFrame, Viseme } from "./frame";

export const VRM_BONES = {
  /** AYRA.vrm should have all of these, or part of her movement is lost. */
  needed: ["head", "neck", "chest", "spine", "leftShoulder", "rightShoulder"],
  /** Used when present. */
  optional: ["upperChest", "leftEye", "rightEye", "jaw", "leftUpperArm", "rightUpperArm"],
} as const;

export const VRM_EXPRESSIONS = [
  "aa",
  "ih",
  "ou",
  "ee",
  "oh",
  "blink",
  "happy",
  "relaxed",
  "sad",
  "surprised",
  "angry",
] as const;

export type VrmBone = (typeof VRM_BONES)["needed" | "optional"][number];
export type VrmExpression = (typeof VRM_EXPRESSIONS)[number];

/** Degrees her eyes turn when she looks fully to one side, or fully up or down. */
const EYE_RANGE = { yaw: 25, pitch: 18 };

const rad = (degrees: number) => (degrees * Math.PI) / 180;

export type VrmPose = {
  expressions: Record<VrmExpression, number>;
  /** Euler angles in radians for the normalised humanoid bones. */
  bones: Partial<Record<VrmBone, [number, number, number]>>;
  /** Degrees, as three-vrm's lookAt takes them: positive yaw to her left, positive pitch down. */
  look: { yaw: number; pitch: number };
};

export function toVrm(frame: AvatarFrame): VrmPose {
  const mouth = (shape: Viseme) =>
    frame.viseme === shape ? Math.min(1, Math.max(0, frame.open)) : 0;
  // The portrait turns less than a real head can, so a model gets a little more.
  const yaw = rad(frame.head.yaw * 1.7);
  const pitch = rad(-frame.head.pitch * 1.6);
  const roll = rad(-frame.head.roll * 1.1);
  const share = (k: number): [number, number, number] => [pitch * k, yaw * k, roll * k];
  const breath = rad(frame.breath * 0.9);
  const lift = rad(frame.shoulders * 2);
  return {
    expressions: {
      aa: mouth("aa"),
      ih: mouth("ih"),
      ou: mouth("ou"),
      ee: mouth("ee"),
      oh: mouth("oh"),
      blink: frame.blink,
      happy: frame.face.happy,
      relaxed: frame.face.relaxed,
      sad: frame.face.sad,
      surprised: frame.face.surprised,
      angry: frame.face.angry ?? 0,
    },
    bones: {
      head: share(0.6),
      neck: share(0.4),
      spine: [breath * 0.3, yaw * 0.12, 0],
      chest: [-breath, 0, 0],
      leftShoulder: [0, 0, lift],
      rightShoulder: [0, 0, -lift],
      // Arms down from the T-pose a model loads in.
      leftUpperArm: [0, 0, -1.2],
      rightUpperArm: [0, 0, 1.2],
      // Mouth shapes already open the mouth; a jaw bone only adds a touch.
      jaw: [frame.viseme === "closed" ? 0 : rad(frame.open * 4), 0, 0],
    },
    look: { yaw: frame.look.x * EYE_RANGE.yaw, pitch: frame.look.y * EYE_RANGE.pitch },
  };
}

/** What a loaded model lacks of what she uses. */
export function missingParts(has: { bones: readonly string[]; expressions: readonly string[] }) {
  return {
    bones: VRM_BONES.needed.filter((b) => !has.bones.includes(b)),
    expressions: VRM_EXPRESSIONS.filter((e) => !has.expressions.includes(e)),
  };
}
