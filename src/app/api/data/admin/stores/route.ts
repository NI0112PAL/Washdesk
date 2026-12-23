import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb/connection";
import { Store, Organization } from "@/lib/mongodb/models";
import { getSessionUser } from "@/lib/auth";

async function requireSuperAdmin() {
  const user = await getSessionUser();
  if (!user || user.role !== "super_admin") return null;
  return user;
}

export async function GET(request: NextRequest) {
  if (!(await requireSuperAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const orgId = request.nextUrl.searchParams.get("orgId");
  await connectDB();
  const filter = orgId ? { org_id: orgId } : {};
  const stores = await Store.find(filter).sort({ created_at: -1 }).lean();
  const orgIds = [...new Set(stores.map((s) => String(s.org_id)))];
  const orgs = await Organization.find({ _id: { $in: orgIds } }).lean();
  const orgMap = new Map(orgs.map((o) => [String(o._id), o.name]));

  return NextResponse.json({
    stores: stores.map((s) => ({
      id: String(s._id),
      org_id: String(s.org_id),
      org_name: orgMap.get(String(s.org_id)) || "",
      code: s.code,
      name: s.name,
      slug: s.slug,
      logo_url: s.logo_url,
      phone: s.phone,
      address: s.address,
      upi_id: s.upi_id,
      whatsapp_enabled: s.whatsapp_enabled,
      created_at: s.created_at instanceof Date ? s.created_at.toISOString() : s.created_at,
    })),
  });
}

export async function PATCH(request: NextRequest) {
  if (!(await requireSuperAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id, ...patch } = await request.json();
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  await connectDB();
  await Store.findByIdAndUpdate(id, patch);
  return NextResponse.json({ success: true });
}

export async function DELETE(request: NextRequest) {
  if (!(await requireSuperAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  await connectDB();
  await Store.findByIdAndDelete(id);
  return NextResponse.json({ success: true });
}
