import { NextRequest, NextResponse } from "next/server";
import { signupUser } from "@/lib/auth";

export async function POST(request: NextRequest) {
  try {
    const { name, email, password } = await request.json();
    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required" }, { status: 400 });
    }
    const user = await signupUser(name || email.split("@")[0], email, password);
    return NextResponse.json({ success: true, user });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Signup failed" }, { status: 400 });
  }
}
