import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { connectDB } from "@/lib/mongodb/connection";
import { Invite, Membership, Organization, User, type IUser } from "@/lib/mongodb/models";
import bcrypt from "bcryptjs";

function secret(): Uint8Array {
  const s = process.env.JWT_SECRET;
  if (!s && process.env.NODE_ENV === "production") throw new Error("JWT_SECRET is not set");
  return new TextEncoder().encode(s || "washdesk-dev-only-secret");
}
const COOKIE_NAME = "washdesk_token";
const EXPIRY = "7d";

export interface JWTPayload {
  userId: string;
  email: string;
  role: string;
}

type UserDoc = Pick<IUser, "name" | "email" | "phone" | "username" | "role"> & { _id: unknown };

/** What the user types to sign in: email, else mobile, else username. Shown wherever an email used to be. */
export function loginIdOf(u: Pick<IUser, "email" | "phone" | "username">): string {
  return u.email || u.phone || u.username || "";
}

/** Indian mobile as 10 digits, or null. Accepts +91, spaces and dashes. */
export function normalizePhone(v: string): string | null {
  const d = v.replace(/[\s\-()+]/g, "");
  if (!/^\d{10,13}$/.test(d)) return null;
  const last10 = d.slice(-10);
  return /^[6-9]\d{9}$/.test(last10) ? last10 : null;
}

// Needs a letter so a mistyped mobile number is never taken as a username.
export const USERNAME_RE = /^(?=.*[a-z])[a-z0-9][a-z0-9._]{2,29}$/;

export type LoginField = { email: string } | { phone: string } | { username: string };

/** Turns whatever was typed into the field to look the user up by. */
export function parseLoginId(raw: string): LoginField | null {
  const v = raw.trim().toLowerCase();
  if (!v) return null;
  if (v.includes("@")) return /^\S+@\S+\.\S+$/.test(v) ? { email: v } : null;
  const phone = normalizePhone(v);
  if (phone) return { phone };
  return USERNAME_RE.test(v) ? { username: v } : null;
}

let indexesSynced: Promise<unknown> | null = null;
/** Older databases have a non-sparse unique email index, which blocks a second user without email. */
export async function ensureUserIndexes() {
  await connectDB();
  indexesSynced ??= User.syncIndexes().catch((e: unknown) => {
    indexesSynced = null;
    throw e;
  });
  await indexesSynced;
}

export async function signToken(payload: JWTPayload): Promise<string> {
  return new SignJWT(payload as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime(EXPIRY)
    .setIssuedAt()
    .sign(secret());
}

export async function verifyToken(token: string): Promise<JWTPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload as unknown as JWTPayload;
  } catch {
    return null;
  }
}

export async function getSessionUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  const payload = await verifyToken(token);
  if (!payload) return null;
  await connectDB();
  const user = await User.findById(payload.userId).lean();
  if (!user) return null;
  return {
    id: String(user._id),
    name: user.name,
    email: loginIdOf(user),
    role: user.role,
    created_at: user.created_at.toISOString(),
  };
}

/** Signs the user in on this response. */
export async function startSession(user: UserDoc) {
  const token = await signToken({ userId: String(user._id), email: loginIdOf(user), role: user.role });
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  });
  return { id: String(user._id), name: user.name, email: loginIdOf(user), role: user.role };
}

/** Pending invites for this email become real access (owner invites also set the business owner). */
export async function acceptInvites(userId: unknown, email: string | undefined) {
  if (!email) return;
  const invites = await Invite.find({ email }).lean();
  if (!invites.length) return;
  await Membership.insertMany(invites.map((i) => ({ user_id: userId, org_id: i.org_id, shop_id: i.shop_id, role: i.role })));
  await Invite.deleteMany({ _id: { $in: invites.map((i) => i._id) } });
  const ownedOrgs = invites.filter((i) => i.role === "owner").map((i) => i.org_id);
  if (ownedOrgs.length) await Organization.updateMany({ _id: { $in: ownedOrgs }, owner_id: null }, { owner_id: userId });
}

export async function loginUser(loginId: string, password: string) {
  const field = parseLoginId(loginId);
  if (!field) throw new Error("Invalid login ID or password");
  await connectDB();
  const user = await User.findOne(field);
  if (!user || !user.password) throw new Error("Invalid login ID or password");
  const valid = await bcrypt.compare(password, user.password);
  if (!valid) throw new Error("Invalid login ID or password");
  return startSession(user);
}

export async function signupUser(name: string, email: string, password: string) {
  await connectDB();
  const mail = email.trim().toLowerCase();
  const exists = await User.findOne({ email: mail });
  if (exists) throw new Error("An account with this email already exists");
  if (password.length < 6) throw new Error("Password must be at least 6 characters");
  const hashed = await bcrypt.hash(password, 12);
  const user = await User.create({ name, email: mail, password: hashed, role: "staff" });
  await acceptInvites(user._id, user.email);
  return startSession(user);
}

/** Google sign-in: match by Google id, then by verified email, else create the account. */
export async function googleUser(profile: { sub: string; email: string; name: string }) {
  await ensureUserIndexes();
  const email = profile.email.toLowerCase();
  let user = await User.findOne({ google_id: profile.sub });
  if (!user) {
    user = await User.findOne({ email });
    if (user) {
      user.google_id = profile.sub;
      await user.save();
    } else {
      user = await User.create({ name: profile.name || email.split("@")[0], email, google_id: profile.sub, role: "staff" });
      await acceptInvites(user._id, email);
    }
  }
  return startSession(user);
}

export async function logoutUser() {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, "", { httpOnly: true, path: "/", maxAge: 0 });
}

export function getTokenCookieName() {
  return COOKIE_NAME;
}
