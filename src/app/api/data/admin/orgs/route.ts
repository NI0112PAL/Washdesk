import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb/connection";
import { Organization, Store, User, Membership, Invite } from "@/lib/mongodb/models";
import { ensureUserIndexes, getSessionUser, parseLoginId } from "@/lib/auth";
import bcrypt from "bcryptjs";
import crypto from "crypto";

async function requireSuperAdmin() {
  const user = await getSessionUser();
  if (!user || user.role !== "super_admin") return null;
  return user;
}

export async function GET() {
  if (!(await requireSuperAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  await connectDB();
  const orgs = await Organization.find().sort({ created_at: -1 }).lean();
  const stores = await Store.find().select("org_id").lean();
  const result = orgs.map((o) => ({
    id: String(o._id),
    name: o.name,
    owner_id: o.owner_id ? String(o.owner_id) : null,
    plan: o.plan,
    subscription_status: o.subscription_status,
    valid_till: o.valid_till,
    created_at: o.created_at instanceof Date ? o.created_at.toISOString() : o.created_at,
    store_count: stores.filter((s) => String(s.org_id) === String(o._id)).length,
  }));
  return NextResponse.json({ orgs: result });
}

export async function POST(request: NextRequest) {
  if (!(await requireSuperAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = await request.json();
  const { name, storeName, phone, address, validTill } = body;
  const loginId = String(body.ownerLoginId ?? body.ownerEmail ?? "");
  const password = body.ownerPassword ? String(body.ownerPassword) : "";
  if (!name || !loginId) return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  const field = parseLoginId(loginId);
  if (!field) return NextResponse.json({ error: "Enter a valid email, 10-digit mobile number or username (3+ letters/numbers)." }, { status: 400 });
  if (password && password.length < 6) return NextResponse.json({ error: "Password must be at least 6 characters." }, { status: 400 });
  if (!password && !("email" in field)) return NextResponse.json({ error: "Set a password for a mobile or username login." }, { status: 400 });

  await ensureUserIndexes();
  let owner = await User.findOne(field);
  // "linked": the login ID already has an account, so its password is left as it is.
  let result: "created" | "linked" | "invited" = owner ? "linked" : "invited";
  if (!owner && password) {
    owner = await User.create({ name: String(body.ownerName || name).trim(), ...field, password: await bcrypt.hash(password, 12), role: "shop_admin" });
    result = "created";
  }

  const org = await Organization.create({
    name, owner_id: owner?._id ?? null, plan: "standard", subscription_status: "active",
    valid_till: validTill || new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  });
  const slug = (storeName || name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + crypto.randomBytes(3).toString("hex");
  await Store.create({ org_id: org._id, name: storeName || name, phone: phone || "", address: address || "", slug, code: "S1" });
  // Email-only owner without an account gets an invite; signing up or Google sign-in with that email joins the business.
  if (owner) await Membership.create({ user_id: owner._id, org_id: org._id, shop_id: null, role: "owner" });
  else await Invite.create({ org_id: org._id, shop_id: null, email: (field as { email: string }).email, role: "owner" });
  return NextResponse.json({ success: true, result });
}

export async function PATCH(request: NextRequest) {
  if (!(await requireSuperAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id, name, plan, status, validTill } = await request.json();
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  await connectDB();
  const update: Record<string, unknown> = {};
  if (name !== undefined) update.name = name;
  if (plan !== undefined) update.plan = plan;
  if (status !== undefined) update.subscription_status = status;
  if (validTill !== undefined) update.valid_till = validTill;
  await Organization.findByIdAndUpdate(id, update);
  return NextResponse.json({ success: true });
}
