import { NextRequest, NextResponse } from "next/server";
import { googleUser } from "@/lib/auth";

const STATE_COOKIE = "washdesk_g_state";

function fail(request: NextRequest) {
  const res = NextResponse.redirect(new URL("/login?error=google", request.url));
  res.cookies.set(STATE_COOKIE, "", { path: "/api/auth/google", maxAge: 0 });
  return res;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const expected = request.cookies.get(STATE_COOKIE)?.value;
  if (!code || !state || !expected || state !== expected) return fail(request);

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "",
        client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
        redirect_uri: new URL("/api/auth/google/callback", request.nextUrl.origin).toString(),
        grant_type: "authorization_code",
      }),
    });
    if (!tokenRes.ok) return fail(request);
    const { access_token } = (await tokenRes.json()) as { access_token?: string };
    if (!access_token) return fail(request);

    const infoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${access_token}` },
    });
    if (!infoRes.ok) return fail(request);
    const info = (await infoRes.json()) as { sub?: string; email?: string; email_verified?: boolean; name?: string };
    if (!info.sub || !info.email || !info.email_verified) return fail(request);

    const user = await googleUser({ sub: info.sub, email: info.email, name: info.name ?? "" });
    const res = NextResponse.redirect(new URL(user.role === "super_admin" ? "/super-admin" : "/dashboard", request.url));
    res.cookies.set(STATE_COOKIE, "", { path: "/api/auth/google", maxAge: 0 });
    return res;
  } catch (e) {
    console.error(e);
    return fail(request);
  }
}
