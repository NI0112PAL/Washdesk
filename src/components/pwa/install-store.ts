import { useSyncExternalStore } from "react";

/**
 * "Install app" state, shared by every install button.
 * Chrome/Edge/Android fire `beforeinstallprompt` once, early, so it is captured at app start
 * (PwaRegister) and kept here until a button asks for it. iOS Safari has no such event, so there we
 * show manual "Share > Add to Home Screen" steps instead.
 */
type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export type InstallState =
  | "none" // nothing to offer (desktop Firefox/Safari, SSR, ...)
  | "installed" // already running as an installed app
  | "prompt" // browser can show its native install dialog
  | "ios" // iPhone/iPad: manual steps
  | "manual"; // other phones where the browser did not offer a prompt: menu steps

let deferred: InstallEvent | null = null;
let installed = false;
let started = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function startInstallCapture() {
  if (started || typeof window === "undefined") return;
  started = true;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installed = true;
    emit();
  });
  window.matchMedia("(display-mode: standalone)").addEventListener("change", emit);
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function snapshot(): InstallState {
  if (installed) return "installed";
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) return "installed";
  if (deferred) return "prompt";
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (ios) return "ios";
  if (/Android|Mobile/i.test(ua)) return "manual";
  return "none";
}

export function useInstallState(): InstallState {
  return useSyncExternalStore(subscribe, snapshot, () => "none");
}

/** Shows the browser's native install dialog. Resolves true if the user accepted. */
export async function promptInstall(): Promise<boolean> {
  const ev = deferred;
  if (!ev) return false;
  deferred = null; // a prompt event can only be used once
  emit();
  await ev.prompt();
  const { outcome } = await ev.userChoice;
  return outcome === "accepted";
}
