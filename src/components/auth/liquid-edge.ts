/**
 * Geometry for the login card's liquid video panel: the clip path (in objectBoundingBox units, 0..1) whose
 * inner edge is an uneven, slowly rippling wave, plus the "rim" line drawn along that edge.
 *
 * Wide screens ("v"): the panel sits on one side of the card, so its left and/or right edge waves.
 *   `inL` / `inR` say how much each edge is an inner edge (1 = wavy and pulled in, 0 = straight on the card edge);
 *   while the panel flows across, both are part-way and `surge` swells the wave.
 * Phones ("h"): the panel sits on top of the card, so only its bottom edge waves.
 */
export interface EdgeState {
  inL: number;
  inR: number;
  surge: number;
  phase: number;
}

const STEPS = 36;
const INSET = 0.1; // how far an inner edge sits inside the panel box (room for the wave)
const REST_AMP = 0.045; // ripple of an inner edge at rest
const H_INSET = 0.12; // phones: bottom edge
const H_AMP = 0.05;

/** Two sines at unrelated frequencies, so the wave never looks like a regular zig-zag. Range about -1..1. */
function wave(t: number, phase: number, seed: number): number {
  return (
    0.62 * Math.sin(Math.PI * 2 * (1.1 * t + phase + seed)) +
    0.38 * Math.sin(Math.PI * 2 * (2.35 * t - phase * 1.4 + seed * 2.3 + 0.2))
  );
}

const f = (n: number) => n.toFixed(4);

/** x of the left or right edge at height t (0 = top, 1 = bottom). */
function edgeX(side: "L" | "R", k: number, t: number, s: EdgeState): number {
  const amp = REST_AMP * k + s.surge * (side === "L" ? 1 : 0.8);
  const base = INSET * k;
  const w = wave(t, s.phase, side === "L" ? 0 : 0.37) * amp;
  return side === "L" ? base + w : 1 - base + w;
}

export function clipPath(orient: "v" | "h", s: EdgeState): string {
  const pts: string[] = [];
  if (orient === "v") {
    // down the left edge, up the right edge
    for (let i = 0; i <= STEPS; i++) {
      const t = i / STEPS;
      pts.push(`${f(edgeX("L", s.inL, t, s))} ${f(t)}`);
    }
    for (let i = STEPS; i >= 0; i--) {
      const t = i / STEPS;
      pts.push(`${f(edgeX("R", s.inR, t, s))} ${f(t)}`);
    }
  } else {
    pts.push("0 0", "1 0");
    const amp = H_AMP + s.surge;
    for (let i = STEPS; i >= 0; i--) {
      const t = i / STEPS;
      pts.push(`${f(t)} ${f(1 - H_INSET + wave(t, s.phase, 0.15) * amp)}`);
    }
  }
  return `M${pts.join(" L")} Z`;
}

/** Open line(s) along the wavy edge(s) only, for the glossy rim. */
export function rimPath(orient: "v" | "h", s: EdgeState): string {
  const line = (xy: (t: number) => [number, number]) => {
    const pts: string[] = [];
    for (let i = 0; i <= STEPS; i++) {
      const [x, y] = xy(i / STEPS);
      pts.push(`${f(x)} ${f(y)}`);
    }
    return `M${pts.join(" L")}`;
  };
  if (orient === "h") {
    const amp = H_AMP + s.surge;
    return line((t) => [t, 1 - H_INSET + wave(t, s.phase, 0.15) * amp]);
  }
  const parts: string[] = [];
  if (s.inL > 0.02 || s.surge > 0.005) parts.push(line((t) => [edgeX("L", s.inL, t, s), t]));
  if (s.inR > 0.02 || s.surge > 0.005) parts.push(line((t) => [edgeX("R", s.inR, t, s), t]));
  return parts.join(" ");
}
