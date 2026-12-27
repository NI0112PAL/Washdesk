"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";

/** Points over the big stain, as fractions of the photo: once most are rubbed, the rest fades out. */
const SPOTS = [
  [0.887, 0.473], [0.782, 0.551], [0.835, 0.551], [0.887, 0.551], [0.52, 0.63], [0.573, 0.63],
  [0.625, 0.63], [0.677, 0.63], [0.782, 0.63], [0.835, 0.63], [0.887, 0.63], [0.625, 0.709],
  [0.677, 0.709], [0.782, 0.709], [0.835, 0.709], [0.887, 0.709], [0.625, 0.788], [0.677, 0.788],
  [0.73, 0.788], [0.782, 0.788], [0.835, 0.788], [0.887, 0.788], [0.625, 0.866], [0.677, 0.866],
  [0.887, 0.866],
];

/** Rub the stain out: the stained photo sits on a canvas over the clean one, and the pointer erases it. */
export function Stain({ orderHref }: { orderHref: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wipeAll = useRef<() => void>(() => {});
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const box = boxRef.current, canvas = canvasRef.current;
    const g = canvas?.getContext("2d");
    if (!box || !canvas || !g) return;
    const img = new Image();
    let last: { x: number; y: number } | null = null;
    let done = false;
    const spots = SPOTS.map(([x, y]) => ({ x, y, hit: false }));
    // where the photo sits in the box, cropped like the image's object-fit and object-position
    const place = () => {
      const w = box.clientWidth, h = box.clientHeight;
      const k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const iw = img.naturalWidth * k, ih = img.naturalHeight * k;
      return { x: (w - iw) * 0.72, y: (h - ih) * 0.6, w: iw, h: ih };
    };

    const paint = () => {
      const w = box.clientWidth, h = box.clientHeight;
      if (!w || !h || !img.naturalWidth) return;
      canvas.width = w;
      canvas.height = h;
      if (done) return;
      const at = place();
      g.globalCompositeOperation = "source-over";
      g.drawImage(img, at.x, at.y, at.w, at.h);
      spots.forEach((s) => { s.hit = false; });
      last = null;
    };
    const finish = () => {
      if (done) return;
      done = true;
      setGone(true);
      gsap.to(canvas, { opacity: 0, duration: 0.7, ease: "power2.out" });
    };
    wipeAll.current = finish;

    const rub = (e: PointerEvent) => {
      if (done || !img.naturalWidth) return;
      const at = place();
      const b = canvas.getBoundingClientRect();
      const x = e.clientX - b.left, y = e.clientY - b.top;
      const r = Math.max(46, b.width * 0.055);
      const from = last ?? { x, y };
      const steps = Math.max(1, Math.ceil(Math.hypot(x - from.x, y - from.y) / (r * 0.3)));
      g.globalCompositeOperation = "destination-out";
      for (let i = 1; i <= steps; i++) {
        const cx = from.x + ((x - from.x) * i) / steps, cy = from.y + ((y - from.y) * i) / steps;
        const d = g.createRadialGradient(cx, cy, 0, cx, cy, r);
        d.addColorStop(0, "rgb(0 0 0 / .5)");
        d.addColorStop(1, "rgb(0 0 0 / 0)");
        g.fillStyle = d;
        g.fillRect(cx - r, cy - r, r * 2, r * 2);
        for (const s of spots) if (!s.hit && Math.hypot(at.x + s.x * at.w - cx, at.y + s.y * at.h - cy) < r * 0.8) s.hit = true;
      }
      last = { x, y };
      if (spots.filter((s) => s.hit).length > spots.length * 0.75) finish();
    };
    const stop = () => { last = null; };

    img.onload = paint;
    img.src = "/site/stain-before.webp";
    const ro = new ResizeObserver(paint);
    ro.observe(box);
    canvas.addEventListener("pointermove", rub);
    canvas.addEventListener("pointerdown", rub);
    canvas.addEventListener("pointerleave", stop);
    return () => {
      ro.disconnect();
      gsap.killTweensOf(canvas);
      canvas.removeEventListener("pointermove", rub);
      canvas.removeEventListener("pointerdown", rub);
      canvas.removeEventListener("pointerleave", stop);
    };
  }, []);

  return (
    <section className="ws-stain" aria-label="Stain removal">
      <div ref={boxRef} className="ws-stain-box">
        {/* eslint-disable-next-line @next/next/no-img-element -- must share its crop with the canvas above it */}
        <img src="/site/stain-after.webp" alt="A clean white shirt" loading="lazy" />
        <canvas ref={canvasRef} data-cursor="" aria-hidden="true" />
      </div>
      <div className="ws-stain-text" data-gone={gone || undefined} aria-live="polite">
        <h2>{gone ? "Gone. That is the idea." : "Chai happens. Rub it out."}</h2>
        {gone ? (
          <Link className="ws-btn ws-btn-navy" href={orderHref}>Send us a stained one</Link>
        ) : (
          <button type="button" className="ws-btn ws-btn-line" onClick={() => wipeAll.current()}>Do it for me</button>
        )}
      </div>
    </section>
  );
}
