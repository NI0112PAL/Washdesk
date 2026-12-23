import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb/connection";
import { User, Plan } from "@/lib/mongodb/models";
import bcrypt from "bcryptjs";

export async function POST() {
  await connectDB();

  const existing = await User.findOne({ role: "super_admin" });
  if (existing) {
    return NextResponse.json({ message: "Super admin already exists", email: existing.email });
  }

  const email = (process.env.SEED_ADMIN_EMAIL || "admin@washdesk.com").toLowerCase();
  const plain = process.env.SEED_ADMIN_PASSWORD || (process.env.NODE_ENV === "production" ? "" : "admin123");
  if (plain.length < 8 && process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Set SEED_ADMIN_PASSWORD (8+ characters) before seeding" }, { status: 400 });
  }
  const password = await bcrypt.hash(plain, 12);
  const admin = await User.create({
    name: "Super Admin",
    email,
    password,
    role: "super_admin",
  });

  const existingPlans = await Plan.countDocuments();
  if (existingPlans === 0) {
    await Plan.insertMany([
      { name: "Trial", price: 0, duration_days: 14, max_stores: 1, max_orders_per_month: 100, features: ["Basic Orders", "1 Store"], is_active: true },
      { name: "Basic", price: 499, duration_days: 30, max_stores: 1, max_orders_per_month: 500, features: ["Orders", "Customers", "Reports", "1 Store"], is_active: true },
      { name: "Pro", price: 999, duration_days: 30, max_stores: 3, max_orders_per_month: 2000, features: ["Orders", "Customers", "Reports", "WhatsApp", "3 Stores", "Team"], is_active: true },
      { name: "Enterprise", price: 2499, duration_days: 30, max_stores: 10, max_orders_per_month: 10000, features: ["Unlimited Orders", "WhatsApp", "10 Stores", "Team", "Priority Support"], is_active: true },
    ]);
  }

  return NextResponse.json({
    message: "Super admin created successfully",
    email: admin.email,
    ...(process.env.SEED_ADMIN_PASSWORD ? {} : { password: plain }),
  });
}
