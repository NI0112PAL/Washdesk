import { createClient } from "@/lib/supabase/client";
import * as XLSX from "xlsx";
import type { Store } from "@/lib/types/database";

interface BackupOptions {
  orgId: string;
  stores: Store[];
  orgName: string;
}

export async function exportBackup({ orgId, stores, orgName }: BackupOptions) {
  const sb = createClient() as any;
  const storeIds = stores.map((s) => s.id);

  const [ordersRes, customersRes, paymentsRes, servicesRes] = await Promise.all([
    sb.from("orders").select("*, customer:customers(name, phone, address)").in("shop_id", storeIds).order("created_at", { ascending: false }),
    sb.from("customers").select("*").eq("org_id", orgId).order("name"),
    sb.from("payments").select("*").in("shop_id", storeIds).order("created_at", { ascending: false }),
    sb.from("service_items").select("*").in("shop_id", storeIds).order("shop_id").order("service_type").order("item_name"),
  ]);

  const orders = ordersRes.data ?? [];
  const customers = customersRes.data ?? [];
  const payments = paymentsRes.data ?? [];
  const services = servicesRes.data ?? [];

  const storeMap = Object.fromEntries(stores.map((s) => [s.id, s.name]));

  const ordersSheet = orders.map((o: any) => ({
    "Order #": `WD-${o.order_number}`,
    Store: storeMap[o.shop_id] ?? "",
    "Customer Name": o.customer?.name ?? "",
    "Customer Phone": o.customer?.phone ?? "",
    Items: (o.items ?? []).map((i: any) => `${i.item_name} x${i.qty}`).join(", "),
    "Total (₹)": o.total_amount,
    "Advance (₹)": o.advance_paid,
    "Balance (₹)": o.balance_amount,
    "Payment Status": o.payment_status,
    "Order Status": o.order_status,
    "Delivery Date": fmtDate(o.delivery_date),
    "Created At": fmtDateTime(o.created_at),
  }));

  const customerOrders = orders as any[];
  const custMap = new Map<string, { count: number; spent: number; dues: number; last: string }>();
  for (const o of customerOrders) {
    const prev = custMap.get(o.customer_id) ?? { count: 0, spent: 0, dues: 0, last: "" };
    prev.count++;
    prev.spent += Number(o.total_amount);
    prev.dues += Number(o.balance_amount);
    if (o.created_at > prev.last) prev.last = o.created_at;
    custMap.set(o.customer_id, prev);
  }

  const customersSheet = customers.map((c: any) => {
    const stats = custMap.get(c.id);
    return {
      Name: c.name,
      Phone: c.phone,
      Address: c.address,
      "Total Orders": stats?.count ?? 0,
      "Total Spent (₹)": stats?.spent ?? 0,
      "Dues (₹)": stats?.dues ?? 0,
      "Last Order": stats?.last ? fmtDate(stats.last) : "",
    };
  });

  const paymentsSheet = payments.map((p: any) => ({
    "Order ID": p.order_id,
    Store: storeMap[p.shop_id] ?? "",
    "Amount (₹)": p.amount,
    Method: p.method,
    "Received At": fmtDateTime(p.created_at),
  }));

  const servicesSheet = services.map((s: any) => ({
    Store: storeMap[s.shop_id] ?? "",
    "Item Name": s.item_name,
    "Service Type": s.service_type,
    "Price (₹)": s.price,
  }));

  const storesSheet = stores.map((s) => ({
    Name: s.name,
    Slug: s.slug,
    Phone: s.phone,
    Address: s.address,
    "UPI ID": s.upi_id ?? "",
    "WhatsApp Enabled": s.whatsapp_enabled ? "Yes" : "No",
    "Created At": fmtDateTime(s.created_at),
  }));

  const wb = XLSX.utils.book_new();
  addSheet(wb, "Orders", ordersSheet);
  addSheet(wb, "Customers", customersSheet);
  addSheet(wb, "Payments", paymentsSheet);
  addSheet(wb, "Services", servicesSheet);
  addSheet(wb, "Stores", storesSheet);

  const date = new Date().toISOString().slice(0, 10);
  const safeName = orgName.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 30);
  XLSX.writeFile(wb, `WashDesk_Backup_${safeName}_${date}.xlsx`);
}

function addSheet(wb: XLSX.WorkBook, name: string, data: Record<string, any>[]) {
  const ws = data.length > 0 ? XLSX.utils.json_to_sheet(data) : XLSX.utils.aoa_to_sheet([["No data"]]);
  if (data.length > 0) {
    const cols = Object.keys(data[0]);
    ws["!cols"] = cols.map((c) => ({ wch: Math.max(c.length + 2, 14) }));
  }
  XLSX.utils.book_append_sheet(wb, ws, name);
}

function fmtDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function fmtDateTime(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
