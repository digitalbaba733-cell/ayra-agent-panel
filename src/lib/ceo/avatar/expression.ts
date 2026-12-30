/**
 * Her expressions: what each one moves on her face and head, and the one she is showing now.
 * The figure eases towards it, so any expression can follow any other without a jump.
 */
import { create } from "zustand";

export const CHANNELS = [
  // New faces cut from her own portrait, eyes and brows ("Up") apart from the mouth ("Low").
  "laughUp",
  "laughLow",
  "surprisedUp",
  "surprisedLow",
  "sadUp",
  "sadLow",
  "angryUp",
  "angryLow",
  "smirkUp",
  "smirkLow",
  // The faces she already had.
  "smile",
  "happy",
  "think",
  // Eyelids, and small movements of her brows, cheeks and mouth corners.
  "shut",
  "winkL",
  "winkR",
  "browL",
  "browR",
  "cheek",
  "cornerL",
  "cornerR",
] as const;
export type FaceChannels = Record<(typeof CHANNELS)[number], number>;

export type Move = {
  yaw: number;
  pitch: number;
  roll: number;
  scale: number;
  y: number;
  shoulders: number;
};

export type Group = "Smiles" | "Feelings" | "Thinking" | "Movement";

type Preset = {
  label: string;
  group: Group;
  ms: number;
  face?: Partial<FaceChannels> | ((t: number) => Partial<FaceChannels>);
  /** Head and shoulder movement, `t` seconds after it began. */
  move?: (t: number) => Partial<Move>;
  /** Where her eyes go, -1 to 1. */
  look?: (t: number) => { x: number; y: number };
};

const { sin, abs, floor } = Math;

export const EXPRESSIONS = {
  smile: {
    label: "Smile",
    group: "Smiles",
    ms: 3000,
    face: { happy: 1, cheek: 1.2, cornerL: 1.3, cornerR: 1.3 },
  },
  gentle: {
    label: "Gentle smile",
    group: "Smiles",
    ms: 3000,
    face: { happy: 0.5, cheek: 0.3 },
    move: () => ({ roll: 5, pitch: -1 }),
  },
  laugh: {
    label: "Laugh",
    group: "Smiles",
    ms: 2800,
    face: { laughUp: 1, laughLow: 1 },
    move: (t) => ({ pitch: 1.5 + sin(t * 13) * 1.4, shoulders: abs(sin(t * 11)) * 1.8 }),
  },
  cute: {
    label: "Cute smile",
    group: "Smiles",
    ms: 3000,
    face: { happy: 1, cheek: 1.5, browL: 0.8, browR: 0.8 },
    move: () => ({ roll: 6, pitch: -1.5 }),
  },
  mischievous: {
    label: "Mischievous",
    group: "Smiles",
    ms: 3200,
    face: { smirkUp: 1, smirkLow: 1 },
    move: () => ({ roll: -5, yaw: 4, pitch: -1.5 }),
    look: () => ({ x: -0.3, y: 0 }),
  },
  wink: {
    label: "Wink",
    group: "Smiles",
    ms: 1500,
    face: { winkR: 1, smirkLow: 1, cheek: 0.8 },
    move: () => ({ roll: 4 }),
  },
  eyesClosed: {
    label: "Eyes closed",
    group: "Smiles",
    ms: 2600,
    face: { shut: 1, smile: 0.5 },
  },
  slowBlink: {
    label: "Slow blink",
    group: "Smiles",
    ms: 2600,
    face: (t) => ({ shut: t > 0.3 && t < 1.7 ? 1 : 0, smile: 0.5 }),
  },

  happy: {
    label: "Happy",
    group: "Feelings",
    ms: 3000,
    face: { laughLow: 1, cheek: 1, browL: 0.8, browR: 0.8 },
    move: () => ({ pitch: 1.5 }),
  },
  excited: {
    label: "Excited",
    group: "Feelings",
    ms: 2800,
    face: { surprisedUp: 0.95, laughLow: 1, browL: 0.8, browR: 0.8 },
    move: (t) => ({ y: -abs(sin(t * 8)) * 0.7, shoulders: abs(sin(t * 8)) * 2, scale: 0.015 }),
  },
  surprised: {
    label: "Surprised",
    group: "Feelings",
    ms: 2400,
    face: { surprisedUp: 1, surprisedLow: 1 },
    move: () => ({ pitch: 3, scale: -0.012, shoulders: 1.5 }),
  },
  amazed: {
    label: "Amazed",
    group: "Feelings",
    ms: 2800,
    face: { surprisedUp: 1, surprisedLow: 0.7, browL: 1, browR: 1, cornerL: 0.8, cornerR: 0.8 },
    move: (t) => ({ scale: 0.03, roll: sin(t * 2) * 3 }),
  },
  sad: {
    label: "Sad",
    group: "Feelings",
    ms: 3200,
    face: { sadUp: 1, sadLow: 1 },
    move: () => ({ pitch: -4, roll: 3, shoulders: -1 }),
    look: () => ({ x: 0, y: 0.2 }),
  },
  disappointed: {
    label: "Disappointed",
    group: "Feelings",
    ms: 3200,
    face: (t) => ({
      sadUp: 0.85,
      angryLow: 0.9,
      cornerL: -0.8,
      cornerR: -0.8,
      shut: t < 0.5 ? 1 : 0,
    }),
    move: (t) => ({ pitch: -3, yaw: t < 1.6 ? sin(t * 6) * 3 : 0, shoulders: -1.2 }),
  },
  serious: {
    label: "Serious",
    group: "Feelings",
    ms: 3000,
    face: { angryUp: 0.45, angryLow: 0.8 },
  },
  angry: {
    label: "Angry",
    group: "Feelings",
    ms: 2800,
    face: { angryUp: 1, angryLow: 1 },
    move: () => ({ pitch: -2.5, scale: 0.012, shoulders: 1 }),
  },

  curious: {
    label: "Curious",
    group: "Thinking",
    ms: 3000,
    face: { browR: 1.7, browL: 0.3, smile: 0.35 },
    move: () => ({ roll: -7, scale: 0.018 }),
  },
  confused: {
    label: "Confused",
    group: "Thinking",
    ms: 3000,
    face: { sadUp: 0.65, browR: 1.4, cornerL: -1.2 },
    move: (t) => ({ roll: 7, yaw: sin(t * 2.5) * 3 }),
  },
  focused: {
    label: "Focused",
    group: "Thinking",
    ms: 3000,
    face: { angryUp: 0.9 },
    move: () => ({ scale: 0.028, pitch: -1.2 }),
  },
  thoughtful: {
    label: "Thoughtful",
    group: "Thinking",
    ms: 3200,
    face: { think: 1, cornerR: 0.8 },
    move: () => ({ roll: -4, pitch: 2, yaw: -4 }),
  },
  eyebrows: {
    label: "Raise eyebrows",
    group: "Thinking",
    ms: 2000,
    face: (t) => {
      const up = t < 0.3 || (t > 0.6 && t < 1.5) ? 1.8 : 0.3;
      return { browL: up, browR: up };
    },
  },
  cheeks: {
    label: "Lift cheeks",
    group: "Thinking",
    ms: 2200,
    face: { happy: 0.35, cheek: 2, cornerL: 1.3, cornerR: 1.3 },
  },

  nod: {
    label: "Nod",
    group: "Movement",
    ms: 1800,
    face: { smile: 0.5 },
    move: (t) =>
      t < 1.5 ? { pitch: -abs(sin(t * 6)) * 8, y: abs(sin(t * 6)) * 0.9 } : { pitch: 0, y: 0 },
  },
  shake: {
    label: "Shake head",
    group: "Movement",
    ms: 1800,
    move: (t) => ({ yaw: t < 1.5 ? sin(t * 8) * 10 : 0 }),
  },
  tilt: {
    label: "Tilt head",
    group: "Movement",
    ms: 2800,
    face: { smile: 0.4 },
    move: (t) => ({ roll: t < 1.3 ? 9 : -9 }),
  },
  turn: {
    label: "Turn head",
    group: "Movement",
    ms: 3400,
    move: (t) => ({ yaw: sin(t * 1.9) * 11 }),
  },
  gaze: {
    label: "Look around",
    group: "Movement",
    ms: 4000,
    look: (t) =>
      [
        { x: -0.9, y: 0 },
        { x: 0.9, y: 0 },
        { x: 0, y: 0.8 },
        { x: 0, y: 0 },
      ][floor(t) % 4] ?? { x: 0, y: 0 },
  },
  shrug: {
    label: "Shrug",
    group: "Movement",
    ms: 2000,
    face: { browL: 1, browR: 1, cornerL: 0.7 },
    move: (t) => ({ shoulders: t < 1.3 ? 4 : 0, roll: t < 1.3 ? 5 : 0 }),
  },
} satisfies Record<string, Preset>;

export type ExpressionId = keyof typeof EXPRESSIONS;
export const expressionOf = (id: ExpressionId): Preset => EXPRESSIONS[id];

export const useExpression = create<{
  id: ExpressionId | null;
  strength: number;
  /** When it began, on the performance.now() clock. */
  at: number;
  /** Her own reaction, which never takes over one the Boss chose. */
  auto: boolean;
}>()(() => ({ id: null, strength: 1, at: 0, auto: false }));

let timer: ReturnType<typeof setTimeout> | undefined;

export function clearExpression() {
  clearTimeout(timer);
  useExpression.setState({ id: null });
}

export function express(id: ExpressionId, strength = 1, auto = false) {
  const now = useExpression.getState();
  if (auto && now.id && !now.auto) return;
  clearTimeout(timer);
  useExpression.setState({ id, strength, at: performance.now(), auto });
  timer = setTimeout(clearExpression, expressionOf(id).ms);
}

/** How she reacts to what the Boss says, from a few telling words; null for a plain message. */
export function reactionTo(text: string): ExpressionId | null {
  const t = text.toLowerCase();
  if (/\b(joke|funny|haha+|lol|laugh)\b/.test(t)) return "laugh";
  if (/\b(wow|amazing|incredible|unbelievable)\b/.test(t)) return "amazed";
  if (/\b(surprise|guess what)\b/.test(t)) return "surprised";
  if (/\b(sad|bad news|lost|miss you)\b/.test(t)) return "sad";
  if (/\b(stupid|useless|terrible|worst)\b/.test(t)) return "disappointed";
  if (/\b(cute|beautiful|pretty|love)\b/.test(t)) return "cute";
  if (/\b(great|good job|well done|thank you|thanks|congratulations)\b/.test(t)) return "happy";
  return null;
}
