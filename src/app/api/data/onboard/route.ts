import { NextRequest, NextResponse } from "next/server";
import { Organization, Store, Membership } from "@/lib/mongodb/models";
import { errorResponse, requireUser } from "@/lib/access";
import crypto from "crypto";

export async function POST(request: NextRequest) {
  try {
    const a = await requireUser();
    if (a.memberships.length > 0) return NextResponse.json({ error: "Already set up" }, { status: 400 });
    const { orgName, storeName, phone, address } = await request.json();
    if (typeof orgName !== "string" || !orgName.trim() || typeof storeName !== "string" || !storeName.trim()) {
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    }
    const validTill = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const org = await Organization.create({ name: orgName.trim(), owner_id: a.user.id, plan: "trial", subscription_status: "active", valid_till: validTill });
    const slug = storeName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + crypto.randomBytes(3).toString("hex");
    const store = await Store.create({ org_id: org._id, name: storeName.trim(), phone: phone || "", address: address || "", slug, code: "S1" });
    await Membership.create({ user_id: a.user.id, org_id: org._id, shop_id: null, role: "owner" });
    return NextResponse.json({ success: true, orgId: String(org._id), storeId: String(store._id) });
  } catch (e) {
    return errorResponse(e);
  }
}
