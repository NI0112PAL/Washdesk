import { createClient } from "@/lib/supabase/client";
import type {
  Customer,
  Membership,
  Order,
  OrderRequest,
  OrderStatus,
  Organization,
  Role,
  Store,
  User,
} from "@/lib/types/database";
import type {
  CustomerSummary,
  DashboardStats,
  OrderDetail,
  OrderPage,
  OrderQuery,
  OrgSummary,
  ReportData,
  Repo,
  SessionData,
} from "./types";

/* eslint-disable @typescript-eslint/no-explicit-any */

function fail(error: { message?: string } | null | undefined): never {
  throw new Error(error?.message || "Something went wrong. Please try again.");
}

function check<T>(res: { data: T; error: { message?: string } | null }): T {
  if (res.error) fail(res.error);
  return res.data;
}

const sb = () => createClient() as any;

function dayStartIso(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

export const supabaseRepo: Repo = {
  async loadSession(): Promise<SessionData | null> {
    const supabase = sb();
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();
    if (!authUser) return null;

    const user = check(await supabase.from("users").select("*").eq("id", authUser.id).single()) as User;
    const isSuperAdmin = user.role === "super_admin";
    const memberships = (check(await supabase.from("memberships").select("*").eq("user_id", authUser.id)) ?? []) as Membership[];

    if (isSuperAdmin) return { user, isSuperAdmin, org: null, stores: [], memberships };
    if (memberships.length === 0) return { user, isSuperAdmin, org: null, stores: [], memberships };

    const orgId = memberships[0].org_id;
    const org = check(await supabase.from("organizations").select("*").eq("id", orgId).single()) as Organization;
    // RLS already limits this to the stores the user may access
    const stores = (check(await supabase.from("shops").select("*").eq("org_id", orgId).order("created_at")) ?? []) as Store[];
    return { user, isSuperAdmin, org, stores, memberships };
  },

  async onboard({ orgName, storeName, phone, address }) {
    check(
      await sb().rpc("create_organization", {
        p_org_name: orgName,
        p_store_name: storeName,
        p_phone: phone,
        p_address: address,
      })
    );
  },

  async createStore({ orgId, name, phone, address, copyFrom }) {
    return check(
      await sb().rpc("create_store", {
        p_org_id: orgId,
        p_name: name,
        p_phone: phone,
        p_address: address,
        p_copy_from: copyFrom ?? null,
      })
    ) as string;
  },

  async updateStore(id, patch) {
    check(await sb().from("shops").update(patch).eq("id", id));
  },

  async renameOrg(orgId, name) {
    check(await sb().from("organizations").update({ name }).eq("id", orgId));
  },

  async saveWhatsAppKey(storeId, key) {
    const res = await fetch("/api/store-secrets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ storeId, apiKey: key }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || "Could not save the WhatsApp key.");
    }
  },

  async listServices(storeId) {
    return (check(
      await sb().from("service_items").select("*").eq("shop_id", storeId).order("service_type").order("item_name")
    ) ?? []) as any;
  },

  async addService(storeId, input) {
    check(await sb().from("service_items").insert({ shop_id: storeId, ...input }));
  },

  async updateService(id, patch) {
    check(await sb().from("service_items").update(patch).eq("id", id));
  },

  async deleteService(id) {
    check(await sb().from("service_items").delete().eq("id", id));
  },

  async findCustomer(orgId, phone) {
    const { data } = await sb().from("customers").select("*").eq("org_id", orgId).eq("phone", phone).maybeSingle();
    return (data as Customer | null) ?? null;
  },

  async listCustomers(orgId, search, limit, offset) {
    let q = sb().from("customers").select("*", { count: "exact" }).eq("org_id", orgId);
    const s = search.trim().replace(/[%,()]/g, "");
    if (s) q = q.or(`name.ilike.%${s}%,phone.ilike.%${s}%`);
    const res = await q.order("name").range(offset, offset + limit - 1);
    const customers = (check(res) ?? []) as Customer[];
    const ids = customers.map((c) => c.id);
    const orders: any[] = ids.length
      ? check(await sb().from("orders").select("customer_id,total_amount,balance_amount,created_at").in("customer_id", ids)) ?? []
      : [];
    const rows: CustomerSummary[] = customers.map((c) => {
      const os = orders.filter((o) => o.customer_id === c.id);
      return {
        customer: c,
        orders_count: os.length,
        total_spent: os.reduce((a, o) => a + Number(o.total_amount), 0),
        dues: os.reduce((a, o) => a + Number(o.balance_amount), 0),
        last_order_at: os.map((o) => o.created_at as string).sort().pop() ?? null,
      };
    });
    return { rows, total: (res.count as number) ?? rows.length };
  },

  async listOrders(q: OrderQuery): Promise<OrderPage> {
    const supabase = sb();
    let customerIds: string[] | null = null;
    const s = (q.search ?? "").trim().replace(/^wd-/i, "").replace(/[%,()]/g, "");
    if (s) {
      const { data } = await supabase
        .from("customers")
        .select("id")
        .or(`name.ilike.%${s}%,phone.ilike.%${s}%`)
        .limit(300);
      customerIds = ((data ?? []) as { id: string }[]).map((c) => c.id);
    }

    const apply = (query: any, withStatus: boolean) => {
      query = query.in("shop_id", q.storeIds);
      if (q.payment === "due") query = query.gt("balance_amount", 0);
      else if (q.payment && q.payment !== "all") query = query.eq("payment_status", q.payment);
      if (q.overdueOnly) query = query.neq("order_status", "Delivered").lt("delivery_date", new Date().toISOString());
      if (s) {
        const parts: string[] = [];
        if (/^\d+$/.test(s) && s.length <= 7) parts.push(`order_number.eq.${s}`);
        if (customerIds && customerIds.length) parts.push(`customer_id.in.(${customerIds.join(",")})`);
        query = parts.length ? query.or(parts.join(",")) : query.eq("id", "00000000-0000-0000-0000-000000000000");
      }
      if (withStatus && q.status && q.status !== "all") query = query.eq("order_status", q.status);
      return query;
    };

    const statuses: OrderStatus[] = ["Received", "Processing", "Ready", "Delivered"];
    const [pageRes, ...countRes] = await Promise.all([
      apply(supabase.from("orders").select("*, customer:customers(*)", { count: "exact" }), true)
        .order("created_at", { ascending: false })
        .range(q.offset, q.offset + q.limit - 1),
      ...statuses.map((st) => apply(supabase.from("orders").select("id", { count: "exact", head: true }), false).eq("order_status", st)),
    ]);
    const orders = (check(pageRes) ?? []) as Order[];
    const counts = { all: 0 } as OrderPage["counts"];
    statuses.forEach((st, i) => {
      counts[st] = (countRes[i].count as number) ?? 0;
      counts.all += counts[st];
    });
    return { orders, total: (pageRes.count as number) ?? orders.length, counts };
  },

  async getOrderDetail(id): Promise<OrderDetail | null> {
    const supabase = sb();
    const { data } = await supabase.from("orders").select("*, customer:customers(*)").eq("id", id).maybeSingle();
    if (!data) return null;
    const order = data as Order;
    const [store, payments, events] = await Promise.all([
      supabase.from("shops").select("*").eq("id", order.shop_id).single(),
      supabase.from("payments").select("*").eq("order_id", id).order("created_at"),
      supabase.from("order_events").select("*").eq("order_id", id).order("created_at"),
    ]);
    return { order, store: check(store) as Store, payments: check(payments) ?? [], events: check(events) ?? [] };
  },

  async createOrder(input) {
    return check(
      await sb().rpc("create_order", {
        p_shop_id: input.storeId,
        p_phone: input.phone,
        p_name: input.name,
        p_address: input.address,
        p_items: input.items,
        p_advance: input.advance,
        p_method: input.method,
        p_delivery_date: input.deliveryDate,
        p_created_at: input.createdAt,
      })
    ) as { id: string; order_number: number; public_token: string };
  },

  async listRequests(storeIds, view) {
    if (storeIds.length === 0) return [];
    let q = sb().from("order_requests").select("*").in("shop_id", storeIds).order("created_at", { ascending: false }).limit(200);
    q = view === "done" ? q.neq("status", "new") : q.eq("status", "new");
    return (check(await q) ?? []) as OrderRequest[];
  },

  async countNewRequests(storeIds) {
    if (storeIds.length === 0) return 0;
    const res = await sb().from("order_requests").select("id", { count: "exact", head: true }).in("shop_id", storeIds).eq("status", "new");
    if (res.error) fail(res.error);
    return (res.count as number | null) ?? 0;
  },

  async getRequest(id) {
    return (check(await sb().from("order_requests").select("*").eq("id", id).maybeSingle()) ?? null) as OrderRequest | null;
  },

  async setRequestStatus(id, status, orderId) {
    check(await sb().rpc("set_request_status", { p_id: id, p_status: status, p_order_id: orderId ?? null }));
  },

  async updateOrderStatus(orderId, status) {
    check(await sb().from("orders").update({ order_status: status }).eq("id", orderId));
  },

  async recordPayment(orderId, amount, method) {
    check(await sb().rpc("record_payment", { p_order_id: orderId, p_amount: amount, p_method: method }));
  },

  async notifyCustomer(orderId, type) {
    const res = await fetch("/api/notify-whatsapp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId, type }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || "Could not prepare the WhatsApp message.");
    }
    const j = await res.json();
    return j.method === "api" ? { method: "api" } : { method: "link", waUrl: j.waUrl };
  },

  async getDashboard(storeIds): Promise<DashboardStats> {
    const d = check(await sb().rpc("get_dashboard", { p_shop_ids: storeIds, p_day_start: dayStartIso() })) as any;
    return {
      orders_today: Number(d.orders_today),
      ready: Number(d.ready),
      in_progress: Number(d.in_progress),
      overdue: Number(d.overdue),
      collected_today: Number(d.collected_today),
      dues_total: Number(d.dues_total),
    };
  },

  async getReport(storeIds, from, to): Promise<ReportData> {
    const r = check(
      await sb().rpc("get_report", { p_shop_ids: storeIds, p_from: from.toISOString(), p_to: to.toISOString() })
    ) as any;
    const n = (v: unknown) => Number(v ?? 0);
    return {
      collected: n(r.collected),
      orders_count: n(r.orders_count),
      orders_value: n(r.orders_value),
      dues_total: n(r.dues_total),
      by_day: (r.by_day ?? []).map((d: any) => ({ day: d.day, collected: n(d.collected) })),
      by_store: (r.by_store ?? []).map((s: any) => ({
        shop_id: s.shop_id, name: s.name, collected: n(s.collected), orders_count: n(s.orders_count),
        orders_value: n(s.orders_value), dues: n(s.dues),
      })),
      by_service: (r.by_service ?? []).map((s: any) => ({ service_type: s.service_type, qty: n(s.qty), amount: n(s.amount) })),
      top_items: (r.top_items ?? []).map((s: any) => ({ item_name: s.item_name, qty: n(s.qty), amount: n(s.amount) })),
    };
  },

  async listTeam(orgId) {
    const supabase = sb();
    const [m, i] = await Promise.all([
      supabase.from("memberships").select("*, user:users(id,name,email)").eq("org_id", orgId),
      supabase.from("invites").select("*").eq("org_id", orgId),
    ]);
    return { members: (check(m) ?? []) as Membership[], invites: check(i) ?? [] };
  },

  async addMember(orgId, email, storeId, role: Role) {
    return check(
      await sb().rpc("add_member", { p_org_id: orgId, p_email: email, p_shop_id: storeId, p_role: role })
    ) as "added" | "invited";
  },

  async removeMember(id) {
    check(await sb().rpc("remove_member", { p_membership_id: id }));
  },

  async removeInvite(id) {
    check(await sb().rpc("remove_invite", { p_invite_id: id }));
  },

  async adminListOrgs(): Promise<OrgSummary[]> {
    const supabase = sb();
    const orgs = (check(await supabase.from("organizations").select("*").order("created_at", { ascending: false })) ?? []) as Organization[];
    const shops = (check(await supabase.from("shops").select("id,org_id")) ?? []) as { org_id: string }[];
    return orgs.map((o) => ({ ...o, store_count: shops.filter((s) => s.org_id === o.id).length }));
  },

  async adminCreateOrg({ name, ownerEmail, storeName, phone, address, validTill }) {
    check(
      await sb().rpc("admin_create_organization", {
        p_name: name, p_owner_email: ownerEmail, p_store_name: storeName,
        p_phone: phone, p_address: address, p_valid_till: validTill,
      })
    );
  },

  async adminUpdateOrg(id, patch) {
    check(
      await sb().rpc("admin_update_organization", {
        p_org: id, p_name: patch.name, p_plan: patch.plan, p_status: patch.status, p_valid_till: patch.validTill,
      })
    );
  },
};
