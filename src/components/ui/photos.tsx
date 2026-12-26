"use client";

import { useRef, useState } from "react";
import { Camera, LoaderCircle, X } from "lucide-react";
import { Modal } from "@/components/ui";
import { useLanguage } from "@/components/providers/language-provider";
import { shrinkPhoto } from "@/lib/photos";
import { cn, formatDate } from "@/lib/utils";

/** Square thumbnails; tapping one opens it large. */
export function PhotoGrid({ photos, onRemove, className }: { photos: { id: string; url: string; created_at?: string }[]; onRemove?: (id: string) => void; className?: string }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState<{ url: string; created_at?: string } | null>(null);
  if (photos.length === 0) return null;
  return (
    <>
      <ul className={cn("flex flex-wrap gap-2", className)}>
        {photos.map((p) => (
          <li key={p.id} className="relative">
            <button type="button" onClick={() => setOpen(p)} aria-label={t("photo.view")} className="block w-20 h-20 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 cursor-pointer">
              {/* eslint-disable-next-line @next/next/no-img-element -- private or in-memory image, nothing to optimise */}
              <img src={p.url} alt="" loading="lazy" className="w-full h-full object-cover" />
            </button>
            {onRemove && (
              <button type="button" onClick={() => onRemove(p.id)} aria-label={t("photo.remove")} className="absolute -top-2 -right-2 w-8 h-8 rounded-full bg-red-600 text-white flex items-center justify-center shadow cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            )}
          </li>
        ))}
      </ul>
      <Modal open={open !== null} onClose={() => setOpen(null)} title={open?.created_at ? formatDate(open.created_at) : t("photo.title")} className="sm:max-w-2xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {open && <img src={open.url} alt="" className="w-full max-h-[70vh] object-contain rounded-xl" />}
      </Modal>
    </>
  );
}

/** Opens the phone's camera or gallery and hands back small JPEGs, at most `room` of them. */
export function AddPhotoButton({ room, onAdd, onError, label, className }: { room: number; onAdd: (photos: string[]) => void | Promise<void>; onError: (message: string) => void; label: string; className?: string }) {
  const { t } = useLanguage();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function pick(files: File[]) {
    if (files.length === 0) return;
    setBusy(true);
    try {
      const small: string[] = [];
      for (const f of files.slice(0, room)) small.push(await shrinkPhoto(f)); // one at a time: phones run out of memory
      await onAdd(small);
    } catch (e) {
      // decode() fails with a DOMException the customer cannot act on
      onError(e instanceof DOMException || !(e instanceof Error) ? t("photo.bad") : e.message);
    } finally {
      setBusy(false);
    }
  }

  if (room <= 0) return null;
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple={room > 1}
        className="hidden"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = ""; // the same photo can be picked again
          void pick(files);
        }}
      />
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className={cn("inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60", className)}>
        {busy ? <LoaderCircle className="w-5 h-5 animate-spin" /> : <Camera className="w-5 h-5" />} {label}
      </button>
    </>
  );
}
