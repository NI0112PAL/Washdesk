"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const EVERY_MS = 20_000;

/** Renders nothing. Keeps the tracking page live: re-reads the order every 20 s while it is on screen. */
export function LiveRefresh() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = setInterval(refresh, EVERY_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);
  return null;
}
