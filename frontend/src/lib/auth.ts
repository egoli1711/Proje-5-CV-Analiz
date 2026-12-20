import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "./db";
import { getDataRoot } from "./storage";
import type { AuthUser, UserRole } from "./types";

export const SESSION_COOKIE_NAME = "cvi_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

const globalForAuth = globalThis as unknown as {
  __cviSessionSecret?: string;
};

function getSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16) {
    return process.env.SESSION_SECRET.trim();
  }
  if (globalForAuth.__cviSessionSecret) {
    return globalForAuth.__cviSessionSecret;
  }
  const secretPath = path.join(getDataRoot(), ".session_secret");
  try {
    if (fs.existsSync(secretPath)) {
      const existing = fs.readFileSync(secretPath, "utf8").trim();
      if (existing.length >= 32) {
        globalForAuth.__cviSessionSecret = existing;
        return existing;
      }
    }
    const generated = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(secretPath, generated, { mode: 0o600 });
    globalForAuth.__cviSessionSecret = generated;
    return generated;
  } catch {
    const ephemeral = crypto.randomBytes(32).toString("hex");
    globalForAuth.__cviSessionSecret = ephemeral;
    return ephemeral;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const original = Buffer.from(originalHex, "hex");
    if (derived.length !== original.length) return false;
    return crypto.timingSafeEqual(derived, original);
  } catch {
    return false;
  }
}

interface SessionPayload {
  uid: string;
  role: UserRole;
  exp: number;
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, "base64url").toString("utf8");
}

export function signSessionToken(userId: string, role: UserRole): string {
  const payload: SessionPayload = {
    uid: userId,
    role,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
  };
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  try {
    const expected = crypto
      .createHmac("sha256", getSessionSecret())
      .update(encoded)
      .digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

    const payload = JSON.parse(base64UrlDecode(encoded)) as SessionPayload;
    if (!payload.uid || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function setSessionCookie(response: NextResponse, userId: string, role: UserRole): void {
  const token = signSessionToken(userId, role);
  const isHttpsProd =
    process.env.NODE_ENV === "production" && process.env.FORCE_INSECURE_COOKIES !== "true";
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: isHttpsProd && process.env.VERCEL === "1",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

function rowToAuthUser(row: Record<string, unknown>): AuthUser {
  return {
    id: String(row.id),
    email: String(row.email),
    full_name: String(row.full_name || ""),
    role: row.role === "admin" ? "admin" : "user",
    profession: row.profession ? String(row.profession) : null,
    target_role: row.target_role ? String(row.target_role) : null,
    kvkk_ai_consent: Boolean(row.kvkk_ai_consent),
    kvkk_consent_at: row.kvkk_consent_at ? String(row.kvkk_consent_at) : null,
    created_at: String(row.created_at),
  };
}

export async function getCurrentUser(req?: NextRequest): Promise<AuthUser | null> {
  let token: string | undefined;
  if (req) {
    token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  } else {
    const store = await cookies();
    token = store.get(SESSION_COOKIE_NAME)?.value;
  }

  const payload = verifySessionToken(token);
  if (!payload) return null;

  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, email, full_name, role, profession, target_role, kvkk_ai_consent, kvkk_consent_at, created_at
       FROM users WHERE id = ?`
    )
    .get(payload.uid);

  if (!row) return null;
  return rowToAuthUser(row);
}

export async function requireUser(
  req?: NextRequest
): Promise<{ user: AuthUser; error: null } | { user: null; error: NextResponse }> {
  const user = await getCurrentUser(req);
  if (!user) {
    return {
      user: null,
      error: NextResponse.json(
        { error: "Bu işlem için oturum açmanız gerekiyor.", code: "UNAUTHORIZED" },
        { status: 401 }
      ),
    };
  }
  return { user, error: null };
}

export async function requireAdmin(
  req?: NextRequest
): Promise<{ user: AuthUser; error: null } | { user: null; error: NextResponse }> {
  const res = await requireUser(req);
  if (res.error) return res;
  if (res.user.role !== "admin") {
    return {
      user: null,
      error: NextResponse.json(
        { error: "Bu alana yalnızca sistem yöneticileri erişebilir.", code: "FORBIDDEN" },
        { status: 403 }
      ),
    };
  }
  return res;
}

export function getRequestIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim().slice(0, 64);
  return req.headers.get("x-real-ip")?.slice(0, 64) || "127.0.0.1";
}
