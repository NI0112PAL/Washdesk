import type { OrderPhoto, PhotoStage } from "@/lib/types/database";

/** "pickup" = when the shop takes the bag from the customer, "delivery" = when it is handed back. */
export const PHOTO_STAGES: PhotoStage[] = ["pickup", "delivery"];

/** Photos are removed on their own after this many days, so they don't fill up the shop's database. */
export const PHOTO_KEEP_DAYS = 90;

/** Largest photo the server accepts. The browser sends far less (see shrinkPhoto). */
export const PHOTO_MAX_BYTES = 700 * 1024;

const PREFIX = "data:image/jpeg;base64,";

/** Checks an uploaded photo (a JPEG data URL) and gives its bytes; null when it is anything else or too big. */
export function decodePhoto(dataUrl: unknown): Buffer | null {
  if (typeof dataUrl !== "string" || !dataUrl.startsWith(PREFIX)) return null;
  if (dataUrl.length > PREFIX.length + Math.ceil(PHOTO_MAX_BYTES / 3) * 4) return null;
  const bytes = Buffer.from(dataUrl.slice(PREFIX.length), "base64");
  const isJpeg = bytes.length > 100 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  return isJpeg ? bytes : null;
}

/** Photo document -> what the shop's screens get: no picture data, only its address. */
export function photoOut(p: { _id: unknown; stage: PhotoStage; created_at: Date }, refId: string): OrderPhoto {
  return {
    id: String(p._id),
    ref_id: refId,
    stage: p.stage,
    // The time makes a retaken photo a new address, so no browser shows the old one.
    url: `/api/order-photo/${p._id}?v=${p.created_at.getTime()}`,
    created_at: p.created_at.toISOString(),
  };
}

/** Photos of one order, by stage. */
export function photosByStage(photos: OrderPhoto[]): Partial<Record<PhotoStage, OrderPhoto>> {
  return Object.fromEntries(photos.map((p) => [p.stage, p]));
}

/** Browser only: a phone photo (often 4 MB and more) -> a JPEG data URL of about 100 KB, clear enough to recognise a bag. */
export async function shrinkPhoto(file: Blob, maxSide = 1100, quality = 0.68): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    // An <img> applies the photo's own rotation, so portrait photos stay upright.
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}
