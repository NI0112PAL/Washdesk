import { jwtVerify } from "jose";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = ["/dashboard", "/orders", "/requests", "/customers", "/photos", "/reports", "/stores", "/team", "/settings", "/super-admin", "/onboarding"];
const COOKIE_NAME = "washdesk_token";
const SECRET = new TextEncoder().encode(process.env.JWT_SECRET || "washdesk-dev-only-secret");

/** Role from a valid session token, or null when signed out. */
async function sessionRole(request: NextRequest): Promise<string | null> {
  const token = request.cookies.get(COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, SECRET);
    return typeof payload.role === "string" ? payload.role : "staff";
  } catch {
    return null;
  }
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const needsAuth = PROTECTED.some((p) => pathname === p || pathname.startsWith(p + "/"));
  const demo = request.cookies.get("washdesk_demo")?.value === "1";
  const role = await sessionRole(request);
  const signedIn = role !== null;

  // Three modules: Super Admin signs in at /admin, Store Admin at /login,
  // customers use the public /order and /track pages (no sign-in).
  if (needsAuth && !signedIn && !demo) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.startsWith("/super-admin") ? "/admin" : "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  if ((pathname === "/login" || pathname === "/admin") && signedIn) {
    const url = request.nextUrl.clone();
    url.pathname = role === "super_admin" ? "/super-admin" : "/dashboard";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|sw.js|offline.html|track|order|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|webmanifest)$).*)"],
};
