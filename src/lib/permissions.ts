import type { Role } from "@/lib/types/database";

export type Permission =
  | "orders.view"
  | "orders.updateStatus"
  | "orders.create"
  | "payments.record"
  | "customers.view"
  | "services.manage"
  | "store.settings"
  | "reports.view"
  | "team.manage"
  | "stores.manage";

const OPERATOR: Permission[] = ["orders.view", "orders.updateStatus"];
const CASHIER: Permission[] = [...OPERATOR, "orders.create", "payments.record", "customers.view"];
const MANAGER: Permission[] = [...CASHIER, "services.manage", "store.settings", "reports.view"];
const OWNER: Permission[] = [...MANAGER, "team.manage", "stores.manage"];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  operator: OPERATOR,
  cashier: CASHIER,
  manager: MANAGER,
  owner: OWNER,
};

export const ROLES: Role[] = ["owner", "manager", "cashier", "operator"];

const RANK: Record<Role, number> = { owner: 4, manager: 3, cashier: 2, operator: 1 };

export function highestRole(roles: Role[]): Role | null {
  if (roles.length === 0) return null;
  return roles.reduce((a, b) => (RANK[a] >= RANK[b] ? a : b));
}

export function roleHas(role: Role | null, perm: Permission): boolean {
  return role ? ROLE_PERMISSIONS[role].includes(perm) : false;
}
