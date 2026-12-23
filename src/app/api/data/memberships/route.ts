import { NextResponse } from "next/server";
import { Membership } from "@/lib/mongodb/models";
import { errorResponse, requireUser } from "@/lib/access";

export async function GET() {
  try {
    const a = await requireUser();
    const memberships = await Membership.find({ user_id: a.user.id }).populate("user_id", "name email phone username").lean();
    const mapped = memberships.map((m) => {
      const u = m.user_id as Record<string, unknown> | null;
      return {
        id: String(m._id),
        _id: String(m._id),
        user_id: u && u._id ? String(u._id) : String(m.user_id),
        org_id: String(m.org_id),
        shop_id: m.shop_id ? String(m.shop_id) : null,
        role: m.role,
        user: u && u._id ? { id: String(u._id), name: u.name, email: String(u.email || u.phone || u.username || "") } : undefined,
      };
    });
    return NextResponse.json({ memberships: mapped });
  } catch (e) {
    return errorResponse(e);
  }
}
