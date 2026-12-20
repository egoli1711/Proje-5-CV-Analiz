import { NextResponse, type NextRequest } from "next/server";
import { clearSessionCookie, getCurrentUser } from "@/lib/auth";
import { logAudit } from "@/lib/kvkk";

export async function POST(req: NextRequest) {
  const user = await getCurrentUser(req);
  if (user) {
    logAudit(user.id, "LOGOUT", "user", user.id);
  }
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
