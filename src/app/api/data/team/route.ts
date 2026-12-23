import { NextRequest, NextResponse } from "next/server";
import { Membership, Invite, User } from "@/lib/mongodb/models";
import { ROLES } from "@/lib/permissions";
import { assertOrg, assertStore, errorResponse, isId, requireUser } from "@/lib/access";

export async function GET(request: NextRequest) {
  try {
    const a = await requireUser();
    const orgId = assertOrg(a, request.nextUrl.searchParams.get("orgId"), "team.manage");
    const memberships = await Membership.find({ org_id: orgId }).populate("user_id", "name email phone username").lean();
    const invites = await Invite.find({ org_id: orgId }).lean();
    const members = memberships.map((m) => {
      const u = m.user_id as Record<string, unknown> | null;
      return {
        id: String(m._id),
        user_id: u && u._id ? String(u._id) : String(m.user_id),
        org_id: String(m.org_id),
        shop_id: m.shop_id ? String(m.shop_id) : null,
        role: m.role,
        user: u && u._id ? { id: String(u._id), name: u.name, email: String(u.email || u.phone || u.username || "") } : undefined,
      };
    });
    const inv = invites.map((i) => ({
      id: String(i._id),
      org_id: String(i.org_id),
      shop_id: i.shop_id ? String(i.shop_id) : null,
      email: i.email,
      role: i.role,
    }));
    return NextResponse.json({ members, invites: inv });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(request: NextRequest) {
  try {
    const a = await requireUser();
    const { orgId, email, storeId, role } = await request.json();
    if (typeof email !== "string" || !email.includes("@") || !ROLES.includes(role)) {
      return NextResponse.json({ error: "Invalid email or role" }, { status: 400 });
    }
    assertOrg(a, orgId, "team.manage");
    if (storeId && (await assertStore(a, storeId)) !== orgId) {
      return NextResponse.json({ error: "Store is not in this business" }, { status: 400 });
    }
    const mail = email.trim().toLowerCase();
    const user = await User.findOne({ email: mail }).lean();
    if (user) {
      const exists = await Membership.findOne({ user_id: user._id, org_id: orgId });
      if (exists) return NextResponse.json({ error: "User is already a member" }, { status: 400 });
      await Membership.create({ user_id: user._id, org_id: orgId, shop_id: storeId || null, role });
      return NextResponse.json({ result: "added" });
    }
    const pending = await Invite.findOne({ org_id: orgId, email: mail });
    if (pending) return NextResponse.json({ error: "Already invited" }, { status: 400 });
    await Invite.create({ org_id: orgId, shop_id: storeId || null, email: mail, role });
    return NextResponse.json({ result: "invited" });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const a = await requireUser();
    const membershipId = request.nextUrl.searchParams.get("membershipId");
    const inviteId = request.nextUrl.searchParams.get("inviteId");
    if (membershipId) {
      const m = isId(membershipId) ? await Membership.findById(membershipId).lean() : null;
      if (!m) return NextResponse.json({ error: "Member not found" }, { status: 404 });
      assertOrg(a, String(m.org_id), "team.manage");
      if (String(m.user_id) === a.user.id) return NextResponse.json({ error: "You can't remove yourself" }, { status: 400 });
      await Membership.findByIdAndDelete(membershipId);
    }
    if (inviteId) {
      const inv = isId(inviteId) ? await Invite.findById(inviteId).lean() : null;
      if (!inv) return NextResponse.json({ error: "Invite not found" }, { status: 404 });
      assertOrg(a, String(inv.org_id), "team.manage");
      await Invite.findByIdAndDelete(inviteId);
    }
    return NextResponse.json({ success: true });
  } catch (e) {
    return errorResponse(e);
  }
}
