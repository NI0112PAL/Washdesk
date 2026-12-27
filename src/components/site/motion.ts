/**
 * How much this visitor wants to move.
 * full: everything. calm: their system asks for less motion, so footage plays and the story still follows the scroll,
 * but nothing spins, swings or trails. still: they pressed pause.
 */
export type Motion = "full" | "calm" | "still";
const KEY = "ws-motion";

export function readMotion(): Motion {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "full" || saved === "still") return saved;
  } catch { /* storage blocked: fall through to the system setting */ }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "calm" : "full";
}

export function saveMotion(m: "full" | "still") {
  try { localStorage.setItem(KEY, m); } catch { /* applies to this visit only */ }
}
