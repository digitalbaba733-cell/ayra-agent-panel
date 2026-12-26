import type { Mood } from "./frame";

/**
 * A plain reading of the words for how they feel. It looks for a few telling phrases; it does
 * not understand the sentence, and a real brain should send the mood itself.
 */
export function moodOf(text: string): Mood {
  const t = text.toLowerCase().replace(/’/g, "'");
  if (/\b(sorry|apolog\w*|can't|cannot|couldn't|unable|i didn't|not yet)\b/.test(t)) return "sorry";
  if (/\b(problem|urgent|error|fail\w*|wrong|broken|risk|warning|bad|angry|upset)\b/.test(t))
    return "concern";
  if (
    /\b(thanks|thank you|great|good (job|work|morning|evening)|well done|excellent|awesome|love|hello|hi|happy|congrat\w*|perfect|nice)\b/.test(
      t,
    )
  )
    return "warm";
  if (/\?\s*$/.test(t)) return "curious";
  return "neutral";
}
