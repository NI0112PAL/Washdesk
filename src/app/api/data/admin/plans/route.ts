import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb/connection";
import { Plan } from "@/lib/mongodb/models";
import { getSessionUser } from "@/lib/auth";

async function requireSuperAdmin() {
  const user = await getSessionUser();
  if (!user || user.role !== "super_admin") return null;
  return user;
}

export async function GET() {
  if (!(await requireSuperAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  await connectDB();
  const plans = await Plan.find().sort({ price: 1 }).lean();
  return NextResponse.json({
    plans: plans.map((p) => ({
      id: String(p._id),
      name: p.name,
      price: p.price,
      duration_days: p.duration_days,
      max_stores: p.max_stores,
      max_orders_per_month: p.max_orders_per_month,
      features: p.features,
      is_active: p.is_active,
      created_at: p.created_at instanceof Date ? p.created_at.toISOString() : p.created_at,
    })),
  });
}

export async function POST(request: NextRequest) {
  if (!(await requireSuperAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = await request.json();
  const { name, price, duration_days, max_stores, max_orders_per_month, features } = body;
  if (!name) return NextResponse.json({ error: "Plan name is required" }, { status: 400 });
  await connectDB();
  const exists = await Plan.findOne({ name });
  if (exists) return NextResponse.json({ error: "A plan with this name already exists" }, { status: 400 });
  const plan = await Plan.create({
    name,
    price: price || 0,
    duration_days: duration_days || 30,
    max_stores: max_stores || 1,
    max_orders_per_month: max_orders_per_month || 500,
    features: features || [],
    is_active: true,
  });
  return NextResponse.json({ success: true, id: String(plan._id) });
}

export async function PATCH(request: NextRequest) {
  if (!(await requireSuperAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id, ...patch } = await request.json();
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  await connectDB();
  await Plan.findByIdAndUpdate(id, patch);
  return NextResponse.json({ success: true });
}

export async function DELETE(request: NextRequest) {
  if (!(await requireSuperAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  await connectDB();
  await Plan.findByIdAndDelete(id);
  return NextResponse.json({ success: true });
}
