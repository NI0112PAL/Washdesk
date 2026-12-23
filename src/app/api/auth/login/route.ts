import { NextRequest, NextResponse } from "next/server";
import { loginUser } from "@/lib/auth";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const loginId = String(body.loginId ?? body.email ?? "");
    const password = String(body.password ?? "");
    if (!loginId || !password) {
      return NextResponse.json({ error: "Login ID and password are required" }, { status: 400 });
    }
    const user = await loginUser(loginId, password);
    return NextResponse.json({ success: true, user });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Login failed" }, { status: 401 });
  }
}
