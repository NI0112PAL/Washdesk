"use client";

import { useEffect, useRef } from "react";
import type { Motion } from "./motion";

const N = 11; // points in the thread
const SEG = 5; // px between them
const BOX = 400; // the canvas is only this big and moves with the pointer

/**
 * A gold button hangs from the pointer on a loose length of thread that trails, sags and coils. The real pointer stays,
 * so pointing never waits for this drawing. Over links the button grows and turns. Mouse only, and only with full motion.
 */
export function ThreadCursor({ motion }: { motion: Motion }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches || motion !== "full") return;

    const root = document.documentElement;
    let raf = 0, scale = 1, x = 0, y = 0, shown = false, typing = false, over = false, down = false;
    let size = 1, spin = 0, alpha = 0;
    const p = Array.from({ length: N }, () => ({ x: 0, y: 0, ox: 0, oy: 0 }));

    const fit = () => {
      const d = Math.min(window.devicePixelRatio, 2);
      canvas.width = canvas.height = BOX * d;
      scale = d;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      x = e.clientX;
      y = e.clientY;
      if (!shown) {
        shown = true;
        p.forEach((q, i) => { q.x = q.ox = x; q.y = q.oy = y + i; });
      }
      const el = e.target instanceof Element ? e.target : null;
      typing = !!el?.closest("input, textarea, select");
      over = !typing && !!el?.closest("a, button, [data-cursor]");
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const leave = () => { shown = false; };
    const press = () => { down = true; };
    const lift = () => { down = false; };

    const tick = () => {
      raf = 0;
      alpha += ((shown && !typing ? 1 : 0) - alpha) * 0.2;
      size += ((down ? 0.8 : over ? 1.75 : 1) - size) * 0.18;
      spin += over ? 0.05 : 0;
      // verlet rope: pinned to the button, light gravity, heavy damping
      let still = 0;
      for (let i = 1; i < N; i++) {
        const q = p[i];
        const vx = (q.x - q.ox) * 0.9, vy = (q.y - q.oy) * 0.9;
        still += Math.abs(vx) + Math.abs(vy);
        q.ox = q.x;
        q.oy = q.y;
        q.x += vx;
        q.y += vy + 0.32;
      }
      for (let k = 0; k < 10; k++) {
        p[0].x = x;
        p[0].y = y;
        for (let i = 1; i < N; i++) {
          const a = p[i - 1], b = p[i];
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
          const m = (d - SEG) / d;
          if (i === 1) { b.x -= dx * m; b.y -= dy * m; }
          else { a.x += dx * m * 0.5; a.y += dy * m * 0.5; b.x -= dx * m * 0.5; b.y -= dy * m * 0.5; }
        }
      }
      canvas.style.transform = `translate(${x}px, ${y}px)`;
      g.setTransform(scale, 0, 0, scale, 0, 0);
      g.clearRect(0, 0, BOX, BOX);
      g.translate(BOX / 2 - x, BOX / 2 - y);
      if (alpha > 0.01) {
        g.globalAlpha = alpha;
        g.lineCap = g.lineJoin = "round";
        const path = () => {
          g.beginPath();
          g.moveTo(p[0].x, p[0].y);
          for (let i = 1; i < N - 1; i++) g.quadraticCurveTo(p[i].x, p[i].y, (p[i].x + p[i + 1].x) / 2, (p[i].y + p[i + 1].y) / 2);
          g.stroke();
        };
        g.strokeStyle = "rgb(11 34 80 / .35)"; g.lineWidth = 3.4; path();
        g.strokeStyle = "#e9b957"; g.lineWidth = 2; path();
        const r = 8 * size;
        g.save();
        g.translate(p[N - 1].x, p[N - 1].y);
        g.rotate(spin);
        g.fillStyle = "#e3b565"; g.strokeStyle = "#0b2250"; g.lineWidth = 1.5;
        g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.stroke();
        g.strokeStyle = "rgb(255 255 255 / .75)"; g.lineWidth = 1.2;
        g.beginPath(); g.arc(0, 0, r * 0.72, 0, 7); g.stroke();
        g.fillStyle = "#0b2250";
        for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { g.beginPath(); g.arc(a * r * 0.24, b * r * 0.24, r * 0.12, 0, 7); g.fill(); }
        g.restore();
        g.globalAlpha = 1;
      }
      const settled = still < 0.6 && !over && Math.abs(size - 1) < 0.01 && (alpha > 0.99 || alpha < 0.01);
      if (!settled) raf = requestAnimationFrame(tick);
    };

    fit();
    window.addEventListener("resize", fit);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", press, { passive: true });
    window.addEventListener("pointerup", lift, { passive: true });
    root.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", fit);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", press);
      window.removeEventListener("pointerup", lift);
      root.removeEventListener("pointerleave", leave);
    };
  }, [motion]);

  return <canvas ref={ref} className="ws-cursor" aria-hidden="true" />;
}
