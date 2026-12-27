import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { Customer, Order } from "@/lib/mongodb/models";
import { assertOrg, errorResponse, escapeRegex, requireUser } from "@/lib/access";

export async function GET(request: NextRequest) {
  try {
    return await list(request);
  } catch (e) {
    return errorResponse(e);
  }
}

async function list(request: NextRequest) {
  const a = await requireUser();
  const orgId = assertOrg(a, request.nextUrl.searchParams.get("orgId"), "customers.view");
  const phone = request.nextUrl.searchParams.get("phone");

  if (phone) {
    const customer = await Customer.findOne({ org_id: orgId, phone }).lean();
    if (!customer) return NextResponse.json({ customer: null });
    return NextResponse.json({
      customer: {
        id: String(customer._id),
        org_id: String(customer.org_id),
        shop_id: String(customer.shop_id),
        phone: customer.phone,
        name: customer.name,
        address: customer.address || "",
        dob: customer.dob || null,
      },
    });
  }

  const search = (request.nextUrl.searchParams.get("search") || "").trim().slice(0, 60);
  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get("limit")) || 20, 1), 200);
  const offset = Math.max(Number(request.nextUrl.searchParams.get("offset")) || 0, 0);

  const filter: Record<string, unknown> = { org_id: orgId };
  const birthMonth = Number(request.nextUrl.searchParams.get("birthMonth"));
  const byBirthday = Number.isInteger(birthMonth) && birthMonth >= 1 && birthMonth <= 12;
  if (byBirthday) filter.dob = { $regex: `^\\d{4}-${String(birthMonth).padStart(2, "0")}-` };
  if (search) {
    filter.$or = [
      { name: { $regex: escapeRegex(search), $options: "i" } },
      { phone: { $regex: escapeRegex(search), $options: "i" } },
    ];
  }

  const [customers, total] = await Promise.all([
    byBirthday
      ? Customer.aggregate([
          { $match: { ...filter, org_id: new mongoose.Types.ObjectId(orgId) } }, // aggregate does not convert ids itself
          { $addFields: { birth_day: { $substrCP: ["$dob", 8, 2] } } },
          { $sort: { birth_day: 1, name: 1 } },
          { $skip: offset },
          { $limit: limit },
        ])
      : Customer.find(filter).sort({ name: 1 }).skip(offset).limit(limit).lean(),
    Customer.countDocuments(filter),
  ]);

  const ids = customers.map((c) => c._id);
  const orders = ids.length ? await Order.find({ customer_id: { $in: ids } }).select("customer_id total_amount balance_amount created_at").lean() : [];

  const rows = customers.map((c) => {
    const os = orders.filter((o) => String(o.customer_id) === String(c._id));
    return {
      customer: {
        id: String(c._id),
        org_id: String(c.org_id),
        shop_id: String(c.shop_id),
        phone: c.phone,
        name: c.name,
        address: c.address || "",
        dob: c.dob || null,
      },
      orders_count: os.length,
      total_spent: os.reduce((a, o) => a + Number(o.total_amount), 0),
      dues: os.reduce((a, o) => a + Number(o.balance_amount), 0),
      last_order_at: os.map((o) => (o.created_at instanceof Date ? o.created_at.toISOString() : String(o.created_at))).sort().pop() ?? null,
    };
  });

  return NextResponse.json({ rows, total });
}
