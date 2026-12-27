import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { OrderStatus, PaymentStatus } from "@/lib/types/database";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

/** Always India time: the hosting server runs on UTC and would otherwise print times 5½ hours early. */
export function formatDate(date: string | Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(date));
}

export function formatDateShort(date: string | Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
  }).format(new Date(date));
}

export function getStatusColor(status: OrderStatus): string {
  const colors: Record<OrderStatus, string> = {
    Received: "bg-slate-100 text-slate-700 border-slate-300",
    Processing: "bg-amber-50 text-amber-700 border-amber-300",
    Ready: "bg-emerald-50 text-emerald-700 border-emerald-300",
    Delivered: "bg-slate-700 text-white border-slate-800",
  };
  return colors[status];
}

export function getStatusDot(status: OrderStatus): string {
  const colors: Record<OrderStatus, string> = {
    Received: "bg-slate-400",
    Processing: "bg-amber-400 status-pulse",
    Ready: "bg-emerald-400 status-pulse",
    Delivered: "bg-slate-600",
  };
  return colors[status];
}

export function getPaymentBadge(status: PaymentStatus): string {
  const colors: Record<PaymentStatus, string> = {
    Unpaid: "bg-red-50 text-red-700 border-red-300",
    Partial: "bg-amber-50 text-amber-700 border-amber-300",
    Paid: "bg-emerald-50 text-emerald-700 border-emerald-300",
  };
  return colors[status];
}

export function generateOrderDisplay(orderNumber: number): string {
  return `WD-${orderNumber}`;
}

/**
 * Public site address used in links we send to customers.
 * NEXT_PUBLIC_APP_URL wins; otherwise the browser's own origin; on Vercel (server) the production domain.
 */
export function getBaseUrl(): string {
  const env = process.env.NEXT_PUBLIC_APP_URL;
  if (env) return env.replace(/\/$/, "");
  if (typeof window !== "undefined") return window.location.origin;
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  return vercel ? `https://${vercel}` : "http://localhost:3000";
}

/** Tracking links use the order's unguessable public_token (demo orders fall back to order number). */
export function getTrackingUrl(
  shopSlug: string,
  order: { order_number: number; public_token?: string }
): string {
  return `${getBaseUrl()}/track/${shopSlug}/${order.public_token ?? order.order_number}`;
}

export function generateUpiUrl(params: {
  upiId: string;
  shopName: string;
  amount: number;
}): string {
  return `upi://pay?pa=${encodeURIComponent(params.upiId)}&pn=${encodeURIComponent(params.shopName)}&am=${params.amount}&cu=INR`;
}

export function getDefaultDeliveryDate(): Date {
  const date = new Date();
  date.setHours(date.getHours() + 48);
  return date;
}

export function getWhatsAppUrl(phone: string, message: string): string {
  const cleanPhone = phone.replace(/\D/g, "");
  const fullPhone = cleanPhone.startsWith("91") ? cleanPhone : `91${cleanPhone}`;
  return `https://wa.me/${fullPhone}?text=${encodeURIComponent(message)}`;
}

/** Home-screen label for a shop: "SparkClean — Hauz Khas" -> "SparkClean" (labels get ~12 characters). */
export function shortShopName(name: string): string {
  const brand = name.split(/\s[—–-]\s/)[0].trim() || name.trim();
  return brand.length > 14 ? brand.slice(0, 14).trim() : brand;
}

/** The shop's public website. */
export function getShopSiteUrl(shopSlug: string, base?: string): string {
  return `${(base || getBaseUrl()).replace(/\/$/, "")}/shop/${shopSlug}`;
}

/** The link a shop shares with customers (QR, WhatsApp status, shop wall). */
export function getOrderPageUrl(shopSlug: string, base?: string): string {
  return `${(base || getBaseUrl()).replace(/\/$/, "")}/order/${shopSlug}`;
}

/**
 * A customer's private link to all their orders. The secret is after the "#", which browsers never send to a server,
 * so it stays out of access logs.
 */
export function getPastOrdersUrl(shopSlug: string, key: string): string {
  return `${getBaseUrl()}/order/${encodeURIComponent(shopSlug)}/my#${key}`;
}
