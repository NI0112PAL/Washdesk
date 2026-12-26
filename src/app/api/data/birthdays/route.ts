import { NextRequest, NextResponse } from "next/server";
import { assertOrg, errorResponse, requireUser } from "@/lib/access";
import { upcomingBirthdays } from "@/lib/dates";
import { Customer } from "@/lib/mongodb/models";

/** Customers whose birthday is today or in the coming week, soonest first. */
export async function GET(request: NextRequest) {
  try {
    const a = await requireUser();
    const orgId = assertOrg(a, request.nextUrl.searchParams.get("orgId"), "customers.view");
    const days = upcomingBirthdays();
    const rows = await Customer.find({ org_id: orgId, dob: { $regex: `-(?:${[...days.keys()].join("|")})$` } }).limit(200).lean();
    const birthdays = rows
      .map((c) => ({
        customer: { id: String(c._id), org_id: String(c.org_id), shop_id: String(c.shop_id), phone: c.phone, name: c.name, address: c.address || "", dob: c.dob },
        in_days: days.get(String(c.dob).slice(5)) ?? 0,
      }))
      .sort((x, y) => x.in_days - y.in_days);
    return NextResponse.json({ birthdays });
  } catch (e) {
    return errorResponse(e);
  }
}
