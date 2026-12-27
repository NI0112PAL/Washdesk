"use client";

import React, { useEffect, useRef, useState } from "react";
import { Camera, ImageOff, RefreshCw } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/toast";
import { Button, Modal, Skeleton } from "@/components/ui";
import { cn, formatDate } from "@/lib/utils";
import { PHOTO_STAGES, photosByStage, shrinkPhoto } from "@/lib/photos";
import type { PhotoOwner } from "@/lib/data/types";
import type { OrderPhoto, PhotoStage } from "@/lib/types/database";

type ByStage = Partial<Record<PhotoStage, OrderPhoto>>;

/** One bag photo with its stage and time; tap it to see it big. Used by the shop and on the customer's order link. */
export function BagPhoto({ photo, stage }: { photo?: OrderPhoto; stage: PhotoStage }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const label = t(`photo.${stage}`);
  return (
    <div className="min-w-0">
      <p className="text-sm font-medium text-slate-800">{label}</p>
      {photo ? (
        <>
          <button type="button" onClick={() => setOpen(true)} aria-label={`${t("photo.title")}: ${label}`} className="mt-1.5 block w-full aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-slate-100 cursor-zoom-in">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.url} alt={label} className="w-full h-full object-cover" />
          </button>
          <p className="mt-1 text-xs text-slate-500">{formatDate(photo.created_at)}</p>
          <Modal open={open} onClose={() => setOpen(false)} title={label} className="sm:max-w-2xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.url} alt={label} className="mx-auto max-h-[70dvh] max-w-full rounded-lg" />
          </Modal>
        </>
      ) : (
        <div className="mt-1.5 w-full aspect-[4/3] rounded-xl border-2 border-dashed border-slate-300 flex flex-col items-center justify-center gap-1.5 text-slate-400">
          <ImageOff className="w-6 h-6" />
          <span className="text-xs">{t("photo.none")}</span>
        </div>
      )}
    </div>
  );
}

function TakePhoto({ again, busy, onFile }: { again: boolean; busy: boolean; onFile: (f: File) => void }) {
  const { t } = useLanguage();
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      {/* "capture" opens the back camera on phones; a computer shows its file picker instead. */}
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // so the same file can be picked again
          if (file) onFile(file);
        }}
      />
      <Button className="w-full mt-2 px-2" variant={again ? "outline" : "default"} loading={busy} onClick={() => input.current?.click()}>
        {!busy && (again ? <RefreshCw className="w-4 h-4" /> : <Camera className="w-4 h-4" />)} {t(again ? "photo.retake" : "photo.take")}
      </Button>
    </>
  );
}

/** Shop side: the bag photos of an order or request, with a camera button for the stages in `canTake`. */
export function BagPhotos({
  owner,
  id,
  stages = PHOTO_STAGES,
  canTake,
  final,
  onPhotos,
}: {
  owner: PhotoOwner;
  id: string;
  stages?: PhotoStage[];
  canTake: Partial<Record<PhotoStage, boolean>>;
  /** Saved photos can no longer be replaced (order delivered); a missing one can still be added. */
  final?: boolean;
  onPhotos?: (photos: ByStage) => void;
}) {
  const { repo } = useApp();
  const { t } = useLanguage();
  const toast = useToast();
  const [photos, setPhotos] = useState<ByStage | null>(null);
  const [busy, setBusy] = useState<PhotoStage | null>(null);

  function show(next: ByStage) {
    setPhotos(next);
    onPhotos?.(next);
  }

  useEffect(() => {
    let cancelled = false;
    repo
      .listPhotos(owner, [id])
      .then((list) => !cancelled && show(photosByStage(list)))
      .catch((e) => {
        if (cancelled) return;
        toast.error(e instanceof Error ? e.message : t("common.error"));
        setPhotos({});
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, owner, id]);

  async function take(stage: PhotoStage, file: File) {
    setBusy(stage);
    try {
      const image = await shrinkPhoto(file).catch(() => { throw new Error(t("photo.unreadable")); });
      const photo = await repo.savePhoto(owner, id, stage, image);
      show({ ...photos, [stage]: photo });
      toast.success(t("photo.saved"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setBusy(null);
    }
  }

  const single = stages.length === 1;
  // A lone missing photo needs only its button, not an empty frame above it.
  if (single && photos && !photos[stages[0]]) {
    return canTake[stages[0]] ? (
      <div>
        <p className="text-sm font-medium text-slate-800">{t("photo.title")} · {t(`photo.${stages[0]}`)}</p>
        <TakePhoto again={false} busy={busy === stages[0]} onFile={(f) => take(stages[0], f)} />
      </div>
    ) : null;
  }

  return (
    <div className={cn("grid gap-3", single ? "grid-cols-1 max-w-60" : "grid-cols-2 max-w-lg")}>
      {stages.map((stage) => (
        <div key={stage} className="min-w-0">
          {photos ? <BagPhoto photo={photos[stage]} stage={stage} /> : <Skeleton className="aspect-[4/3] rounded-xl" />}
          {photos && canTake[stage] && !(final && photos[stage]) && (
            <TakePhoto again={Boolean(photos[stage])} busy={busy === stage} onFile={(f) => take(stage, f)} />
          )}
        </div>
      ))}
    </div>
  );
}
