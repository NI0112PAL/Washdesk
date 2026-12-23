"use client";

import { useEffect } from "react";
import { startInstallCapture } from "./install-store";

/**
 * Mounted once in the root layout. Captures the "install app" event and registers the service worker.
 * The worker runs in production builds only: in dev it would serve stale chunks and fight hot reload,
 * so any worker left over from a production run on the same port is removed.
 */
export function PwaRegister() {
  useEffect(() => {
    startInstallCapture();
    if (!("serviceWorker" in navigator)) return;

    if (process.env.NODE_ENV !== "production") {
      void navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => void r.unregister()));
      void caches?.keys().then((keys) => keys.filter((k) => k.startsWith("washdesk-")).forEach((k) => void caches.delete(k)));
      return;
    }
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      /* installability and offline page are nice-to-have; the app works without them */
    });
  }, []);

  return null;
}
