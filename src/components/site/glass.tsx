import type { ReactNode } from "react";

/**
 * Glass panel: lit rim and tint, drawn once. It does not blur what is behind it by default, because re-blurring moving
 * footage on every frame is what made the page stutter on laptops with built-in graphics.
 */
export function Glass({ children, className = "", radius = 28 }: { children: ReactNode; className?: string; radius?: number }) {
  return <div className={`ws-glass ${className}`} style={{ borderRadius: radius }}>{children}</div>;
}
