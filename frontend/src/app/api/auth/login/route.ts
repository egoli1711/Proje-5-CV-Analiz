import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb, getDataMode } from "@/lib/db";
import { setSessionCookie, verifyPassword } from "@/lib/auth";
import { logAudit } from "@/lib/kvkk";

const loginSchema = z.object({
  email: z.string().trim().email("Geçerli bir e-posta adresi giriniz.").toLowerCase(),
  password: z.string().min(1, "Şifre boş bırakılamaz."),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Geçersiz giriş bilgileri." },
        { status: 400 }
      );
    }

    const { email, password } = parsed.data;
    const db = getDb();
    const row = db
      .prepare(
        `SELECT id, email, password_hash, full_name, role, profession, target_role,
                kvkk_ai_consent, kvkk_consent_at, created_at
         FROM users WHERE email = ?`
      )
      .get(email);

    if (!row || !verifyPassword(password, String(row.password_hash))) {
      return NextResponse.json(
        { error: "E-posta veya şifre hatalı." },
        { status: 401 }
      );
    }

    const userId = String(row.id);
    const role = row.role === "admin" ? "admin" : "user";
    logAudit(userId, "LOGIN", "user", userId, { mode: getDataMode() });

    const res = NextResponse.json({
      user: {
        id: userId,
        email: String(row.email),
        full_name: String(row.full_name),
        role,
        profession: row.profession ? String(row.profession) : null,
        target_role: row.target_role ? String(row.target_role) : null,
        kvkk_ai_consent: Boolean(row.kvkk_ai_consent),
        kvkk_consent_at: row.kvkk_consent_at ? String(row.kvkk_consent_at) : null,
        created_at: String(row.created_at),
      },
      data_mode: getDataMode(),
    });
    setSessionCookie(res, userId, role);
    return res;
  } catch (err) {
    console.error("[auth/login]", err);
    return NextResponse.json(
      { error: "Giriş işlemi sırasında bir sunucu hatası oluştu." },
      { status: 500 }
    );
  }
}
