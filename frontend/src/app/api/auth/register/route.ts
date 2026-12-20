import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb, getDataMode } from "@/lib/db";
import { getRequestIp, hashPassword, setSessionCookie } from "@/lib/auth";
import { logAudit, recordConsent } from "@/lib/kvkk";

const registerSchema = z.object({
  email: z.string().trim().email("Geçerli bir e-posta adresi giriniz.").toLowerCase(),
  password: z
    .string()
    .min(8, "Şifre en az 8 karakter olmalıdır.")
    .max(128, "Şifre çok uzun."),
  full_name: z
    .string()
    .trim()
    .min(2, "Ad Soyad en az 2 karakter olmalıdır.")
    .max(100, "Ad Soyad çok uzun."),
  data_processing_consent: z.boolean().refine((v) => v === true, {
    message: "Kayıt olmak için KVKK veri işleme aydınlatma metnini onaylamalısınız.",
  }),
  ai_transfer_consent: z.boolean().optional().default(false),
  market_matching_consent: z.boolean().optional().default(true),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Geçersiz kayıt bilgileri." },
        { status: 400 }
      );
    }

    const { email, password, full_name, ai_transfer_consent, market_matching_consent } = parsed.data;
    const db = getDb();

    const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
    if (existing) {
      return NextResponse.json(
        { error: "Bu e-posta adresi ile zaten bir hesap bulunuyor." },
        { status: 409 }
      );
    }

    const userId = crypto.randomUUID();
    const now = new Date().toISOString();
    const ip = getRequestIp(req);

    db.prepare(
      `INSERT INTO users (
        id, email, password_hash, full_name, role, profession, target_role,
        kvkk_ai_consent, kvkk_consent_at, is_local_seed, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'user', NULL, NULL, ?, ?, 0, ?, ?)`
    ).run(
      userId,
      email,
      hashPassword(password),
      full_name,
      ai_transfer_consent ? 1 : 0,
      ai_transfer_consent ? now : null,
      now,
      now
    );

    recordConsent(userId, "data_processing", true, ip);
    recordConsent(userId, "ai_transfer", ai_transfer_consent, ip);
    recordConsent(userId, "market_matching", market_matching_consent, ip);
    logAudit(userId, "REGISTER", "user", userId, { mode: getDataMode() });

    const res = NextResponse.json(
      {
        user: {
          id: userId,
          email,
          full_name,
          role: "user",
          profession: null,
          target_role: null,
          kvkk_ai_consent: ai_transfer_consent,
          kvkk_consent_at: ai_transfer_consent ? now : null,
          created_at: now,
        },
        data_mode: getDataMode(),
      },
      { status: 201 }
    );
    setSessionCookie(res, userId, "user");
    return res;
  } catch (err) {
    console.error("[auth/register]", err);
    return NextResponse.json(
      { error: "Kayıt işlemi sırasında bir sunucu hatası oluştu." },
      { status: 500 }
    );
  }
}
