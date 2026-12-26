"use client";

import { useEffect, useRef, useState } from "react";
import { Camera } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/toast";
import { Card, CardHeader, ConfirmDialog } from "@/components/ui";
import { AddPhotoButton, PhotoGrid } from "@/components/ui/photos";
import { MAX_STAGE_PHOTOS, photosOf } from "@/lib/photos";
import type { Order, OrderPhoto } from "@/lib/types/database";

/** Photos taken when the clothes come in and go out, side by side, to check they are the same items. */
export function OrderPhotos({ order, photos, onChanged }: { order: Order; photos: OrderPhoto[]; onChanged: () => void | Promise<void> }) {
  const { repo, can, locked } = useApp();
  const { t } = useLanguage();
  const toast = useToast();
  const ref = useRef<HTMLDivElement>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mayAdd = can("orders.updateStatus", order.shop_id) && !locked;
  const mayRemove = can("orders.create", order.shop_id) && !locked;
  const fromCustomer = photosOf(photos, "customer");

  // Links like /orders/<id>#photos: the card appears only after the order has loaded.
  useEffect(() => {
    if (window.location.hash === "#photos") ref.current?.scrollIntoView({ block: "center" });
  }, []);

  async function add(stage: "pickup" | "drop", list: string[]) {
    try {
      for (const p of list) await repo.addPhoto(order.id, stage, p);
    } finally {
      await onChanged(); // also after a failure: earlier photos of the batch were saved
    }
  }

  async function remove() {
    if (!removing) return;
    setBusy(true);
    try {
      await repo.deletePhoto(removing);
      setRemoving(null);
      await onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div ref={ref} id="photos" className="scroll-mt-24">
      <Card>
        <CardHeader title={t("photo.title")} icon={<Camera className="w-4 h-4" />} />
        <div className="p-4 sm:p-5 space-y-4">
          <p className="text-xs text-slate-500">{t("photo.hint")}</p>
          {fromCustomer.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-slate-800 mb-2">{t("photo.customer")}</h3>
              <PhotoGrid photos={fromCustomer} />
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            {(["pickup", "drop"] as const).map((stage) => {
              const list = photosOf(photos, stage);
              return (
                <div key={stage} className="rounded-xl border border-slate-200 p-3 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-800">{t(`photo.${stage}`)}</h3>
                  {list.length === 0 && <p className="text-sm text-slate-400">{t("photo.none")}</p>}
                  <PhotoGrid photos={list} onRemove={mayRemove ? setRemoving : undefined} className="gap-3" />
                  {mayAdd && (
                    <AddPhotoButton
                      room={MAX_STAGE_PHOTOS - list.length}
                      label={t("photo.add")}
                      onAdd={(urls) => add(stage, urls)}
                      onError={(m) => toast.error(m)}
                      className="w-full h-11 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </Card>
      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        onConfirm={remove}
        title={t("photo.remove")}
        message={t("photo.removeMsg")}
        confirmLabel={t("photo.remove")}
        cancelLabel={t("common.cancel")}
        danger
        loading={busy}
      />
    </div>
  );
}
