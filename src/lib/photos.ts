import type { OrderPhoto } from "@/lib/types/database";

/** Item photos are shrunk on the phone and stored as small JPEGs (roughly 100 KB each). */
export const MAX_CUSTOMER_PHOTOS = 4;
export const MAX_STAGE_PHOTOS = 6;
const MAX_BYTES = 600_000;
const MAX_SIDE = 1024;

/** Browser only: any picture the phone can show -> small JPEG data URL. */
export async function shrinkPhoto(file: File): Promise<string> {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    let side = MAX_SIDE;
    for (;;) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Could not read the photo");
      ctx.fillStyle = "#fff"; // transparent PNGs would turn black
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL("image/jpeg", 0.7);
      if (url.length * 0.75 < MAX_BYTES * 0.9 || side <= 400) return url;
      side = Math.round(side * 0.75);
    }
  } finally {
    URL.revokeObjectURL(src);
  }
}

/** Server: checks an uploaded data URL really is a small JPEG. Throws otherwise. */
export function readJpeg(v: unknown): Buffer {
  const m = typeof v === "string" && v.length < MAX_BYTES * 1.4 ? /^data:image\/jpeg;base64,([A-Za-z0-9+/]+=*)$/.exec(v) : null;
  const data = m ? Buffer.from(m[1], "base64") : null;
  if (!data || data.length > MAX_BYTES || data.length < 100 || data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff) {
    throw new Error("This photo could not be used. Please try another one.");
  }
  return data;
}

/** Customers have no login, so their photo links carry the order's tracking token. */
export function photoUrl(id: string, token?: string): string {
  return `/api/photo/${id}${token ? `?t=${encodeURIComponent(token)}` : ""}`;
}

export function photosOf(photos: OrderPhoto[] | undefined, stage: OrderPhoto["stage"]): OrderPhoto[] {
  return (photos ?? []).filter((p) => p.stage === stage);
}
