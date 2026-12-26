"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

/** Displacement map for a rounded slab of glass: flat in the middle, bending light in towards the rim. */
function rimMap(w: number, h: number, radius: number, bezel: number): string {
  const s = 0.5; // half size is plenty for a smooth map
  const W = Math.max(2, Math.round(w * s)), H = Math.max(2, Math.round(h * s));
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  if (!g) return "";
  const img = g.createImageData(W, H);
  const r = Math.min(radius, w / 2, h / 2);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const px = x / s - w / 2, py = y / s - h / 2;
      const qx = Math.abs(px) - (w / 2 - r), qy = Math.abs(py) - (h / 2 - r);
      const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
      const len = Math.hypot(ox, oy);
      const depth = r - len - Math.min(Math.max(qx, qy), 0); // distance in from the rim
      let nx = 0, ny = 0;
      if (len > 0) { nx = (ox / len) * Math.sign(px); ny = (oy / len) * Math.sign(py); }
      else if (qx > qy) nx = Math.sign(px);
      else ny = Math.sign(py);
      const k = Math.max(0, 1 - depth / bezel) ** 2;
      const i = (y * W + x) * 4;
      img.data[i] = 128 - nx * k * 127;
      img.data[i + 1] = 128 - ny * k * 127;
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  return c.toDataURL();
}

/**
 * Liquid glass panel. Chromium can run an SVG filter on the backdrop, so there the page behind really refracts
 * at the rim; other browsers get the frosted version from the stylesheet.
 */
export function Glass({ children, className = "", radius = 28, bezel = 22, strength = 46 }: {
  children: ReactNode; className?: string; radius?: number; bezel?: number; strength?: number;
}) {
  const id = `ws-lg-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<SVGFEImageElement>(null);

  useEffect(() => {
    const el = ref.current, map = mapRef.current;
    if (!el || !map || !("chrome" in window) || !CSS.supports("backdrop-filter", "url(#a)")) return;
    const draw = () => {
      const w = el.offsetWidth, h = el.offsetHeight;
      if (!w || !h) return;
      map.setAttribute("width", String(w));
      map.setAttribute("height", String(h));
      map.setAttribute("href", rimMap(w, h, radius, bezel));
      el.style.backdropFilter = `url(#${id}) blur(3px) saturate(1.5)`;
    };
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    return () => ro.disconnect();
  }, [id, radius, bezel]);

  return (
    <div ref={ref} className={`ws-glass ${className}`} style={{ borderRadius: radius }}>
      <svg width="0" height="0" aria-hidden="true" className="ws-glass-defs">
        <filter id={id} x="0" y="0" width="100%" height="100%" filterUnits="objectBoundingBox" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
          <feImage ref={mapRef} x="0" y="0" preserveAspectRatio="none" result="map" />
          <feDisplacementMap in="SourceGraphic" in2="map" scale={strength} xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      {children}
    </div>
  );
}
