import type { Store } from "@/lib/types/database";

interface BackupOptions {
  orgId: string;
  stores: Store[];
  orgName: string;
}

export async function exportBackup({ orgId, stores, orgName }: BackupOptions) {
  const XLSX = await import("xlsx");
  const storeIds = stores.map((s) => s.id);
  const storeMap = Object.fromEntries(stores.map((s) => [s.id, s.name]));

  const [ordersRes, customersRes] = await Promise.all([
    fetch("/api/data/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ storeIds, limit: 10000, offset: 0 }),
    }).then((r) => r.json()),
    fetch(`/api/data/customers?orgId=${orgId}&search=&limit=10000&offset=0`).then((r) => r.json()),
  ]);

  const orders = ordersRes.orders ?? [];
  const customers = (customersRes.rows ?? []).map((r: { customer: Record<string, unknown> }) => r.customer);

  const ordersSheet = orders.map((o: Record<string, unknown>) => ({
    "Order #": `WD-${o.order_number}`,
    Store: storeMap[o.shop_id as string] ?? "",
    "Customer Name": (o.customer as Record<string, unknown>)?.name ?? "",
    "Customer Phone": (o.customer as Record<string, unknown>)?.phone ?? "",
    Items: (o.items as { item_name: string; qty: number }[] ?? []).map((i) => `${i.item_name} x${i.qty}`).join(", "),
    "Pick & Drop": o.express ? "Fast" : o.pickup ? "Yes" : "",
    "Distance (km)": typeof o.distance_km === "number" ? o.distance_km : "",
    "Delivery Fee (₹)": o.delivery_fee ?? 0,
    "Fast Fee (₹)": o.express_fee ?? 0,
    "Discount (₹)": o.discount ?? 0,
    "Total (₹)": o.total_amount,
    "Advance (₹)": o.advance_paid,
    "Balance (₹)": o.balance_amount,
    "Payment Status": o.payment_status,
    "Order Status": o.order_status,
    "Delivery Date": fmtDate(o.delivery_date as string),
    "Created At": fmtDateTime(o.created_at as string),
  }));

  const custMap = new Map<string, { count: number; spent: number; dues: number; last: string }>();
  for (const o of orders) {
    const prev = custMap.get(o.customer_id) ?? { count: 0, spent: 0, dues: 0, last: "" };
    prev.count++;
    prev.spent += Number(o.total_amount);
    prev.dues += Number(o.balance_amount);
    if (o.created_at > prev.last) prev.last = o.created_at;
    custMap.set(o.customer_id, prev);
  }

  const customersSheet = customers.map((c: Record<string, unknown>) => {
    const stats = custMap.get(c.id as string);
    return {
      Name: c.name,
      Phone: c.phone,
      Address: c.address,
      "Date of Birth": c.dob ?? "",
      "Total Orders": stats?.count ?? 0,
      "Total Spent (₹)": stats?.spent ?? 0,
      "Dues (₹)": stats?.dues ?? 0,
      "Last Order": stats?.last ? fmtDate(stats.last) : "",
    };
  });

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
  addSheet(XLSX, wb, "Orders", ordersSheet);
  addSheet(XLSX, wb, "Customers", customersSheet);
  addSheet(XLSX, wb, "Stores", storesSheet);

  const date = new Date().toISOString().slice(0, 10);
  const safeName = orgName.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 30);
  XLSX.writeFile(wb, `WashDesk_Backup_${safeName}_${date}.xlsx`);
}

function addSheet(XLSX: typeof import("xlsx"), wb: import("xlsx").WorkBook, name: string, data: Record<string, unknown>[]) {
  const ws = data.length > 0 ? XLSX.utils.json_to_sheet(data) : XLSX.utils.aoa_to_sheet([["No data"]]);
  if (data.length > 0) {
    const cols = Object.keys(data[0]);
    ws["!cols"] = cols.map((c) => ({ wch: Math.max(c.length + 2, 14) }));
  }
  XLSX.utils.book_append_sheet(wb, ws, name);
}

interface AdminBackupOptions {
  stores: { id: string; org_id: string; org_name: string; code: string | null; name: string; slug: string; phone: string; address: string; upi_id: string | null; whatsapp_enabled: boolean; created_at: string }[];
}

export async function exportAdminBackup({ stores }: AdminBackupOptions) {
  const XLSX = await import("xlsx");

  const storesSheet = stores.map((s) => ({
    "Business": s.org_name,
    "Store Name": s.name,
    "Code": s.code ?? "",
    "Slug": s.slug,
    "Phone": s.phone,
    "Address": s.address,
    "UPI ID": s.upi_id ?? "",
    "WhatsApp Enabled": s.whatsapp_enabled ? "Yes" : "No",
    "Created At": fmtDateTime(s.created_at),
  }));

  const wb = XLSX.utils.book_new();
  addSheet(XLSX, wb, "Stores", storesSheet);

  const date = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `WashDesk_Admin_Backup_${date}.xlsx`);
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
