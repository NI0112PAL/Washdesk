"use client";

import { useEffect, useState } from "react";
import type { PublicStorePayload } from "@/lib/types/database";

/**
 * A real shop comes from the database, already up to date. The sample shop's admin is the demo kept in this browser,
 * so show what was changed there (rates, phone, address, charges), also while both are open in two tabs.
 */
export function usePublicShop(data: PublicStorePayload): PublicStorePayload {
  const [edited, setEdited] = useState<PublicStorePayload | null>(null);

  useEffect(() => {
    if (!data.sample) return;
    let gone = false;
    const read = () =>
      void import("@/lib/data/demo-repo")
        .then((m) => m.findDemoShop())
        .catch(() => null) // blocked or broken storage: keep the sample
        .then((shop) => { if (!gone) setEdited(shop); });
    read();
    window.addEventListener("storage", read);
    return () => {
      gone = true;
      window.removeEventListener("storage", read);
    };
  }, [data.sample]);

  return edited ?? data;
}
