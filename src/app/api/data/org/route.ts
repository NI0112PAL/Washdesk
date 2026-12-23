import { NextRequest, NextResponse } from "next/server";
import { Organization } from "@/lib/mongodb/models";
import { assertOrg, errorResponse, requireUser } from "@/lib/access";

export async function GET(request: NextRequest) {
  try {
    const a = await requireUser();
    const id = assertOrg(a, request.nextUrl.searchParams.get("id"));
    const org = await Organization.findById(id).lean();
    if (!org) return NextResponse.json({ org: null });
    return NextResponse.json({
      org: {
        id: String(org._id),
        _id: String(org._id),
        name: org.name,
        owner_id: org.owner_id ? String(org.owner_id) : null,
        plan: org.plan,
        subscription_status: org.subscription_status,
        valid_till: org.valid_till,
        created_at: org.created_at instanceof Date ? org.created_at.toISOString() : org.created_at,
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const a = await requireUser();
    const { id, name } = await request.json();
    if (typeof name !== "string" || !name.trim()) return NextResponse.json({ error: "Missing name" }, { status: 400 });
    assertOrg(a, id, "stores.manage");
    await Organization.findByIdAndUpdate(id, { name: name.trim() });
    return NextResponse.json({ success: true });
  } catch (e) {
    return errorResponse(e);
  }
}
