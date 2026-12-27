"use client";

import { useEffect, useRef } from "react";
import type { Motion } from "./motion";

/** Silent looping footage that loads and plays only while it is on screen. Pausing motion keeps the still. */
export function Clip({ name, motion, className }: { name: string; motion: Motion; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v || motion === "still") return;
    v.muted = true; // React leaves this out of the server HTML, and autoplay needs it
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) void v.play().catch(() => {});
      else v.pause();
    }, { rootMargin: "200px" });
    io.observe(v);
    return () => io.disconnect();
  }, [motion]);
  return <video ref={ref} className={className} src={`/site/${name}.mp4`} poster={`/site/${name}.webp`} muted loop playsInline preload="none" disablePictureInPicture aria-hidden="true" />;
}
