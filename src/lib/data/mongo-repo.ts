import type { Membership, Organization, Role, Store, User } from "@/lib/types/database";
import { buildPastOrdersMessage } from "@/lib/messages";
import { getWhatsAppUrl } from "@/lib/utils";
import { deliverySettings } from "@/lib/delivery";
import type { DashboardStats, OrderDetail, OrderPage, OrderQuery, OrgSummary, ReportData, Repo, SessionData } from "./types";

export const mongoRepo: Repo = {
  async loadSession(): Promise<SessionData | null> {
    const res = await fetch("/api/auth/me");
    if (!res.ok) return null;
    const { user: u } = await res.json();
    if (!u) return null;

    const user: User = { id: u.id, name: u.name, email: u.email, role: u.role, created_at: u.created_at ?? "" };
    const isSuperAdmin = user.role === "super_admin";

    const mRes = await fetch(`/api/data/memberships?userId=${user.id}`);
    const { memberships: rawMembers } = await mRes.json();
    const memberships: Membership[] = (rawMembers ?? []).map((m: Record<string, unknown>) => ({
      id: String(m._id ?? m.id),
      user_id: String(m.user_id),
      org_id: String(m.org_id),
      shop_id: m.shop_id ? String(m.shop_id) : null,
      role: m.role as Role,
      user: m.user as Membership["user"],
    }));

    if (isSuperAdmin) return { user, isSuperAdmin, org: null, stores: [], memberships };
    if (memberships.length === 0) return { user, isSuperAdmin, org: null, stores: [], memberships };

    const orgId = memberships[0].org_id;
    const oRes = await fetch(`/api/data/org?id=${orgId}`);
    const { org: rawOrg } = await oRes.json();
    const org: Organization | null = rawOrg ? {
      id: String(rawOrg._id ?? rawOrg.id),
      name: rawOrg.name,
      owner_id: rawOrg.owner_id ? String(rawOrg.owner_id) : null,
      plan: rawOrg.plan,
      subscription_status: rawOrg.subscription_status,
      valid_till: rawOrg.valid_till,
      created_at: rawOrg.created_at,
    } : null;

    const sRes = await fetch(`/api/data/stores?orgId=${orgId}`);
    const { stores: rawStores } = await sRes.json();
    const stores: Store[] = (rawStores ?? []).map((s: Record<string, unknown>) => ({
      id: String(s._id ?? s.id),
      org_id: String(s.org_id),
      code: s.code ?? null,
      name: s.name,
      slug: s.slug,
      logo_url: s.logo_url ?? null,
      phone: s.phone,
      address: s.address,
      upi_id: s.upi_id ?? null,
      whatsapp_enabled: s.whatsapp_enabled ?? false,
      whatsapp_provider: s.whatsapp_provider ?? "AiSensy",
      lat: typeof s.lat === "number" ? s.lat : null,
      lng: typeof s.lng === "number" ? s.lng : null,
      delivery: deliverySettings(s.delivery),
      created_at: s.created_at,
    }));

    return { user, isSuperAdmin, org, stores, memberships };
  },

  async onboard({ orgName, storeName, phone, address }) {
    const res = await fetch("/api/data/onboard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orgName, storeName, phone, address }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || "Onboarding failed");
    }
  },

  async createStore({ orgId, name, phone, address, copyFrom }) {
    const res = await fetch("/api/data/stores", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orgId, name, phone, address, copyFrom }),
    });
    const j = await res.json();
    if (!res.ok) throw new Error(j.error || "Failed to create store");
    return j.id;
  },

  async updateStore(storeId, patch) {
    const res = await fetch("/api/data/stores", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: storeId, ...patch }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || "Failed to update store");
    }
  },

  async renameOrg(orgId, name) {
    const res = await fetch("/api/data/org", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: orgId, name }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || "Failed to rename org");
    }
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
    const res = await fetch(`/api/data/services?shopId=${storeId}`);
    const j = await res.json();
    return j.services ?? [];
  },

  async addService(storeId, input) {
    const res = await fetch("/api/data/services", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shopId: storeId, ...input }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || "Failed to add service");
    }
  },

  async updateService(serviceId, patch) {
    const res = await fetch("/api/data/services", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: serviceId, ...patch }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || "Failed to update service");
    }
  },

  async deleteService(serviceId) {
    const res = await fetch(`/api/data/services?id=${serviceId}`, { method: "DELETE" });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || "Failed to delete service");
    }
  },

  async findCustomer(orgId, phone) {
    const res = await fetch(`/api/data/customers?orgId=${orgId}&phone=${encodeURIComponent(phone)}`);
    const j = await res.json();
    return j.customer ?? null;
  },

  async listCustomers(orgId, search, limit, offset, birthMonth) {
    const params = new URLSearchParams({ orgId, search, limit: String(limit), offset: String(offset) });
    if (birthMonth) params.set("birthMonth", String(birthMonth));
    const res = await fetch(`/api/data/customers?${params}`);
    const j = await res.json();
    return { rows: j.rows ?? [], total: j.total ?? 0 };
  },

  async listOrders(q: OrderQuery): Promise<OrderPage> {
    const res = await fetch("/api/data/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(q),
    });
    const j = await res.json();
    return j;
  },

  async getOrderDetail(orderId): Promise<OrderDetail | null> {
    const res = await fetch(`/api/data/orders?id=${orderId}`);
    const j = await res.json();
    return j.detail ?? null;
  },

  async createOrder(input) {
    const res = await fetch("/api/data/orders/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const j = await res.json();
    if (!res.ok) throw new Error(j.error || "Failed to create order");
    return j;
  },

  async listPhotos(owner, ids) {
    if (ids.length === 0) return [];
    const res = await fetch(`/api/data/orders/photos?${new URLSearchParams({ owner, ids: ids.join(",") })}`);
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || "Failed to load photos");
    return j.photos ?? [];
  },

  async savePhoto(owner, ownerId, stage, image) {
    const res = await fetch("/api/data/orders/photos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ owner, id: ownerId, stage, image }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || "Failed to save the photo");
    return j.photo;
  },

  async listCustomerPhotos(storeIds, search, limit, offset) {
    const params = new URLSearchParams({ storeIds: storeIds.join(","), search, limit: String(limit), offset: String(offset) });
    const res = await fetch(`/api/data/photos?${params}`);
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || "Failed to load photos");
    return j;
  },

  async listRequests(storeIds, view) {
    const params = new URLSearchParams({ storeIds: storeIds.join(","), view });
    const res = await fetch(`/api/data/requests?${params}`);
    const j = await res.json();
    return j.requests ?? [];
  },

  async countNewRequests(storeIds) {
    const params = new URLSearchParams({ storeIds: storeIds.join(","), count: "true" });
    const res = await fetch(`/api/data/requests?${params}`);
    const j = await res.json();
    return j.count ?? 0;
  },

  async getRequest(requestId) {
    const res = await fetch(`/api/data/requests?id=${requestId}`);
    const j = await res.json();
    return j.request ?? null;
  },

  async setRequestStatus(requestId, status, orderId) {
    const res = await fetch("/api/data/requests", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: requestId, status, orderId }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || "Failed to update request");
    }
  },

  async updateOrderStatus(orderId, status) {
    const res = await fetch("/api/data/orders/status", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: orderId, status }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || "Failed to update status");
    }
  },

  async recordPayment(orderId, amount, method) {
    const res = await fetch("/api/data/orders/payment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId, amount, method }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || "Failed to record payment");
    }
  },

  async pastOrdersWaUrl(customerId) {
    const res = await fetch("/api/data/customers/orders-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customerId }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || "Could not prepare the WhatsApp message.");
    return getWhatsAppUrl(j.phone, buildPastOrdersMessage(j.name, j.store, j.key));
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
    const res = await fetch("/api/data/dashboard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ storeIds }),
    });
    const j = await res.json();
    return j;
  },

  async getReport(storeIds, from, to): Promise<ReportData> {
    const res = await fetch("/api/data/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ storeIds, from: from.toISOString(), to: to.toISOString() }),
    });
    const j = await res.json();
    return j;
  },

  async listTeam(orgId) {
    const res = await fetch(`/api/data/team?orgId=${orgId}`);
    const j = await res.json();
    return { members: j.members ?? [], invites: j.invites ?? [] };
  },

  async addMember(orgId, email, storeId, role: Role) {
    const res = await fetch("/api/data/team", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orgId, email, storeId, role }),
    });
    const j = await res.json();
    if (!res.ok) throw new Error(j.error || "Failed to add member");
    return j.result;
  },

  async removeMember(membershipId) {
    const res = await fetch(`/api/data/team?membershipId=${membershipId}`, { method: "DELETE" });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || "Failed to remove member");
    }
  },

  async removeInvite(inviteId) {
    const res = await fetch(`/api/data/team?inviteId=${inviteId}`, { method: "DELETE" });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || "Failed to remove invite");
    }
  },

  async adminListOrgs(): Promise<OrgSummary[]> {
    const res = await fetch("/api/data/admin/orgs");
    const j = await res.json();
    return j.orgs ?? [];
  },

  async adminCreateOrg(input) {
    const res = await fetch("/api/data/admin/orgs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || "Failed to create organization");
    return j.result;
  },

  async adminUpdateOrg(orgId, patch) {
    const res = await fetch("/api/data/admin/orgs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: orgId, ...patch }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || "Failed to update organization");
    }
  },

  async adminListStores() {
    const res = await fetch("/api/data/admin/stores");
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || "Failed to load shops");
    return j.stores ?? [];
  },

  async adminOverview() {
    const res = await fetch("/api/data/admin/overview");
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || "Failed to load dashboard");
    return j.overview;
  },
};
