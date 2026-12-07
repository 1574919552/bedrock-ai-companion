// Pure logic (no game imports): facial expression presets. They map to the model's own switches
// (mouth variants of the YSM model: 0 default, 1 scared, 2 crazy, 3 laugh, 4 "ww", 5 shocked, 6 angry; plus blush and shock).
export type Emote = "neutral" | "happy" | "shy" | "surprised" | "angry" | "cheeky";
export interface Face { mouth: number; blush: boolean; shock: boolean }

export const FACES: Record<Emote, Face> = {
  neutral: { mouth: 0, blush: false, shock: false },
  happy: { mouth: 3, blush: false, shock: false },
  shy: { mouth: 0, blush: true, shock: false },
  surprised: { mouth: 5, blush: false, shock: true },
  angry: { mouth: 6, blush: false, shock: false },
  cheeky: { mouth: 4, blush: true, shock: false },
};
