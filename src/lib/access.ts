import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { Membership, Store } from "@/lib/mongodb/models";
import { roleHas, type Permission } from "@/lib/permissions";
import type { Role } from "@/lib/types/database";

export class AccessError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type SessionUser = NonNullable<Awaited<ReturnType<typeof getSessionUser>>>;

export interface Access {
  user: SessionUser;
  isSuperAdmin: boolean;
  memberships: { org_id: string; shop_id: string | null; role: Role }[];
}

export function isId(v: unknown): v is string {
  return typeof v === "string" && /^[a-f0-9]{24}$/i.test(v);
}

export function oids(ids: string[]): mongoose.Types.ObjectId[] {
  return ids.map((i) => new mongoose.Types.ObjectId(i));
}

export function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function pick<T extends object>(src: T, keys: readonly string[]): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const k of keys) if (k in src) out[k] = (src as Record<string, unknown>)[k];
  return out as Partial<T>;
}

export async function requireUser(): Promise<Access> {
  const user = await getSessionUser();
  if (!user) throw new AccessError(401, "Unauthorized");
  const ms = await Membership.find({ user_id: user.id }).lean();
  return {
    user,
    isSuperAdmin: user.role === "super_admin",
    memberships: ms.map((m) => ({
      org_id: String(m.org_id),
      shop_id: m.shop_id ? String(m.shop_id) : null,
      role: m.role as Role,
    })),
  };
}

function allowed(roles: Role[], perm?: Permission): boolean {
  return roles.length > 0 && (!perm || roles.some((r) => roleHas(r, perm)));
}

export function assertOrg(a: Access, orgId: unknown, perm?: Permission): string {
  if (!isId(orgId)) throw new AccessError(400, "Invalid organization");
  if (a.isSuperAdmin) return orgId;
  const roles = a.memberships.filter((m) => m.org_id === orgId).map((m) => m.role);
  if (!allowed(roles, perm)) throw new AccessError(403, "Forbidden");
  return orgId;
}

/** Checks the user may act on every store; returns each store's org id. */
export async function assertStores(a: Access, storeIds: unknown, perm?: Permission): Promise<string[]> {
  if (!Array.isArray(storeIds) || !storeIds.every(isId)) throw new AccessError(400, "Invalid store");
  const unique = [...new Set(storeIds as string[])];
  const stores = await Store.find({ _id: { $in: unique } }).select("org_id").lean();
  if (stores.length !== unique.length) throw new AccessError(404, "Store not found");
  const orgIds = new Set<string>();
  for (const s of stores) {
    const orgId = String(s.org_id);
    orgIds.add(orgId);
    if (a.isSuperAdmin) continue;
    const roles = a.memberships
      .filter((m) => m.org_id === orgId && (m.shop_id === null || m.shop_id === String(s._id)))
      .map((m) => m.role);
    if (!allowed(roles, perm)) throw new AccessError(403, "Forbidden");
  }
  return [...orgIds];
}

export async function assertStore(a: Access, storeId: unknown, perm?: Permission): Promise<string> {
  const [orgId] = await assertStores(a, [storeId], perm);
  return orgId;
}

export function errorResponse(e: unknown) {
  if (e instanceof AccessError) return NextResponse.json({ error: e.message }, { status: e.status });
  console.error(e);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}
