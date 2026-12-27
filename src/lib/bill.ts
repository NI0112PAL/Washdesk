import { orderCharges } from "@/lib/delivery";
import { formatCurrency, formatDate, generateOrderDisplay } from "@/lib/utils";
import type { Order, Store } from "@/lib/types/database";

/**
 * The customer's bill, drawn in the browser as a picture. The same drawing is used for the image and the PDF,
 * for the shop and for the customer, so they can never differ. Drawing (instead of a PDF library) also keeps
 * Hindi and Gujarati text correct, because the browser does the text shaping.
 */
export type BillShop = Pick<Store, "name" | "address" | "phone">;
export type BillOrder = Pick<
  Order,
  "order_number" | "items" | "total_amount" | "advance_paid" | "balance_amount" | "delivery_date" | "created_at" | "pickup" | "express" | "distance_km" | "delivery_fee" | "express_fee"
> & { customer?: { name: string; phone: string } };

export interface BillTexts {
  billNo: string;
  date: string;
  delivery: string;
  customer: string;
  phone: string;
  item: string;
  qty: string;
  amount: string;
  clothes: string;
  deliveryCharge: string;
  free: string;
  fast: string;
  total: string;
  paid: string;
  balance: string;
  thanks: string;
  itemName: (name: string) => string;
  serviceName: (service: Order["items"][number]["service_type"]) => string;
}

const W = 720;
const PAD = 44;
const SCALE = 2;
const NAVY = "#0a192f";
const GOLD = "#e3b464";
const INK = "#0f172a";
const GREY = "#5b6678";
const LINE = "#dfe4ea";

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= width) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    // A single word wider than the column is cut into pieces.
    for (const ch of word) {
      if (line && ctx.measureText(line + ch).width > width) {
        lines.push(line);
        line = "";
      }
      line += ch;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Draws the bill and returns its height. Called twice: once to measure, once for real. */
function paint(ctx: CanvasRenderingContext2D, shop: BillShop, order: BillOrder, tx: BillTexts, family: string, height: number): number {
  const font = (size: number, weight = 400) => { ctx.font = `${weight} ${size}px ${family}`; };
  const text = (s: string, x: number, y: number, color: string, align: CanvasTextAlign = "left") => {
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(s, x, y);
  };
  const rule = (y: number) => { ctx.fillStyle = LINE; ctx.fillRect(PAD, y, W - PAD * 2, 1.5); };
  const right = W - PAD;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, height);

  // Shop
  font(34, 700);
  const nameLines = wrap(ctx, shop.name, W - PAD * 2);
  font(19);
  const addressLines = shop.address ? wrap(ctx, shop.address, W - PAD * 2) : [];
  const headH = 40 + nameLines.length * 42 + addressLines.length * 26 + (shop.phone ? 28 : 0) + 18;
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, W, headH);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, headH, W, 6);
  let y = 36;
  font(34, 700);
  for (const l of nameLines) { y += 36; text(l, PAD, y, "#ffffff"); y += 6; }
  font(19);
  for (const l of addressLines) { y += 26; text(l, PAD, y, "#c3ccda"); }
  if (shop.phone) { y += 28; text(`${tx.phone}: ${shop.phone}`, PAD, y, "#c3ccda"); }

  // Bill number and dates
  y = headH + 6 + 50;
  font(18, 600);
  text(tx.billNo, PAD, y, GREY);
  text(tx.date, right, y, GREY, "right");
  y += 36;
  font(30, 700);
  text(generateOrderDisplay(order.order_number), PAD, y, INK);
  font(20, 600);
  text(formatDate(order.created_at), right, y - 2, INK, "right");
  y += 30;
  ctx.fillStyle = "#fdf4e1";
  ctx.beginPath();
  ctx.roundRect(PAD, y, W - PAD * 2, 62, 12);
  ctx.fill();
  font(20, 600);
  text(tx.delivery, PAD + 20, y + 39, "#6b4a10");
  font(23, 700);
  text(formatDate(order.delivery_date), right - 20, y + 40, INK, "right");
  y += 62 + 42;

  // Customer
  if (order.customer?.name) {
    font(18, 600);
    text(tx.customer, PAD, y, GREY);
    font(22, 700);
    for (const l of wrap(ctx, order.customer.name, W - PAD * 2)) { y += 31; text(l, PAD, y, INK); }
    if (order.customer.phone) { y += 28; font(20); text(order.customer.phone, PAD, y, GREY); }
    y += 40;
  }

  // Clothes
  const qtyX = 510;
  font(18, 600);
  text(tx.item, PAD, y, GREY);
  text(tx.qty, qtyX, y, GREY, "center");
  text(tx.amount, right, y, GREY, "right");
  y += 14;
  rule(y);
  for (const it of order.items) {
    y += 34;
    font(22, 600);
    const lines = wrap(ctx, tx.itemName(it.item_name), qtyX - PAD - 50);
    text(String(it.qty), qtyX, y, INK, "center");
    text(formatCurrency(it.price * it.qty), right, y, INK, "right");
    lines.forEach((l, i) => { if (i) y += 28; text(l, PAD, y, INK); });
    y += 26;
    font(18);
    text(`${tx.serviceName(it.service_type)} · ${formatCurrency(it.price)}`, PAD, y, GREY);
    y += 16;
    rule(y);
  }

  // Money
  const row = (label: string, value: string, size: number, weight: number, color = INK) => {
    y += size + 16;
    font(size, weight);
    text(label, PAD, y, weight >= 700 ? INK : GREY);
    text(value, right, y, color, "right");
  };
  const c = orderCharges(order);
  y += 4;
  if (c.show) {
    row(tx.clothes, formatCurrency(c.clothes), 20, 500);
    row(`${tx.deliveryCharge}${c.km !== null ? ` (${c.km} km)` : ""}`, c.delivery === 0 ? tx.free : formatCurrency(c.delivery), 20, 500);
    if (c.express > 0) row(tx.fast, formatCurrency(c.express), 20, 500);
  }
  row(tx.total, formatCurrency(order.total_amount), 26, 700);
  row(tx.paid, formatCurrency(order.advance_paid), 20, 500, "#047857");
  y += 20;
  rule(y);
  row(tx.balance, formatCurrency(order.balance_amount), 28, 700, order.balance_amount > 0 ? "#b91c1c" : "#047857");

  y += 54;
  font(19);
  for (const l of wrap(ctx, tx.thanks, W - PAD * 2)) { text(l, W / 2, y, GREY, "center"); y += 26; }
  return y + 14;
}

export async function drawBill(shop: BillShop, order: BillOrder, tx: BillTexts): Promise<HTMLCanvasElement> {
  await document.fonts?.ready;
  const family = getComputedStyle(document.body).fontFamily || "sans-serif";
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const height = Math.ceil(paint(ctx, shop, order, tx, family, 0));
  canvas.width = W * SCALE;
  canvas.height = height * SCALE; // resizing clears the canvas and its state
  ctx.scale(SCALE, SCALE);
  paint(ctx, shop, order, tx, family, height);
  return canvas;
}

export function billFileName(orderNumber: number, ext: "pdf" | "png"): string {
  return `Bill-${generateOrderDisplay(orderNumber)}.${ext}`;
}

export function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not make the bill image."))), "image/png"));
}

/** One-page PDF, A5 wide, holding the bill picture. */
export function canvasToPdf(canvas: HTMLCanvasElement): Blob {
  const jpeg = Uint8Array.from(atob(canvas.toDataURL("image/jpeg", 0.92).split(",")[1]), (ch) => ch.charCodeAt(0));
  const w = 420;
  const h = Math.round((w * canvas.height) / canvas.width);
  const draw = `q ${w} 0 0 ${h} 0 0 cm /Bill Do Q`;
  const objects: (string | Uint8Array<ArrayBuffer>)[][] = [
    ["<< /Type /Catalog /Pages 2 0 R >>"],
    ["<< /Type /Pages /Kids [3 0 R] /Count 1 >>"],
    [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Bill 4 0 R >> >> /Contents 5 0 R >>`],
    [
      `<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
      jpeg,
      "\nendstream",
    ],
    [`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`],
  ];
  const parts: (string | Uint8Array<ArrayBuffer>)[] = [];
  let size = 0;
  const add = (p: string | Uint8Array<ArrayBuffer>) => { parts.push(p); size += p.length; }; // every string here is ASCII
  add("%PDF-1.4\n");
  const offsets = objects.map((body, i) => {
    const at = size;
    add(`${i + 1} 0 obj\n`);
    body.forEach(add);
    add("\nendobj\n");
    return at;
  });
  const xref = size;
  add(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`);
  add(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
