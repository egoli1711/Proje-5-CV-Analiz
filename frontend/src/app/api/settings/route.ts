import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { clearSessionCookie, getRequestIp, requireUser } from "@/lib/auth";
import { getDb, getDataMode } from "@/lib/db";
import {
  deleteUserAccountCascade,
  exportUserData,
  getLatestConsents,
  logAudit,
  recordConsent,
} from "@/lib/kvkk";

const updateSchema = z.object({
  full_name: z.string().trim().min(2).max(100).optional(),
  profession: z.string().trim().max(120).optional().nullable(),
  target_role: z.string().trim().max(120).optional().nullable(),
  consents: z
    .object({
      data_processing: z.boolean().optional(),
      ai_transfer: z.boolean().optional(),
      market_matching: z.boolean().optional(),
    })
    .optional(),
  career_goal: z
    .object({
      title: z.string().trim().min(2).max(120),
      target_date: z.string().optional().nullable(),
      notes: z.string().max(500).optional().nullable(),
    })
    .optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;

  if (req.nextUrl.searchParams.get("export") === "1") {
    logAudit(auth.user.id, "KVKK_DATA_EXPORT", "user", auth.user.id);
    const data = exportUserData(auth.user.id);
    return new NextResponse(JSON.stringify(data, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="cv-intelligence-verilerim.json"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const db = getDb();
  const goals = db
    .prepare(`SELECT * FROM career_goals WHERE user_id = ? ORDER BY updated_at DESC`)
    .all(auth.user.id);

  return NextResponse.json({
    user: auth.user,
    consents: getLatestConsents(auth.user.id),
    goals,
    data_mode: getDataMode(),
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Geçersiz ayar bilgisi." },
        { status: 400 }
      );
    }

    const db = getDb();
    const now = new Date().toISOString();
    const ip = getRequestIp(req);

    if (
      parsed.data.full_name !== undefined ||
      parsed.data.profession !== undefined ||
      parsed.data.target_role !== undefined
    ) {
      const nextName = parsed.data.full_name ?? auth.user.full_name;
      const nextProf =
        parsed.data.profession !== undefined ? parsed.data.profession : auth.user.profession;
      const nextTarget =
        parsed.data.target_role !== undefined ? parsed.data.target_role : auth.user.target_role;

      db.prepare(
        `UPDATE users SET full_name = ?, profession = ?, target_role = ?, updated_at = ? WHERE id = ?`
      ).run(nextName, nextProf || null, nextTarget || null, now, auth.user.id);
      logAudit(auth.user.id, "PROFILE_UPDATE", "user", auth.user.id);
    }

    if (parsed.data.consents) {
      for (const key of ["data_processing", "ai_transfer", "market_matching"] as const) {
        const val = parsed.data.consents[key];
        if (typeof val === "boolean") {
          recordConsent(auth.user.id, key, val, ip);
          logAudit(auth.user.id, val ? "CONSENT_GRANTED" : "CONSENT_REVOKED", "kvkk_consent", key);
        }
      }
    }

    if (parsed.data.career_goal) {
      const g = parsed.data.career_goal;
      db.prepare(
        `INSERT INTO career_goals (
          id, user_id, title, category, status, priority, progress_percent, target_date, notes, created_at, updated_at
        ) VALUES (?, ?, ?, 'role_transition', 'in_progress', 'high', 0, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        auth.user.id,
        g.title,
        g.target_date || null,
        g.notes || null,
        now,
        now
      );
    }

    const updatedUserRow = db
      .prepare(
        `SELECT id, email, full_name, role, profession, target_role, kvkk_ai_consent, kvkk_consent_at, created_at
         FROM users WHERE id = ?`
      )
      .get(auth.user.id);

    return NextResponse.json({
      ok: true,
      user: updatedUserRow
        ? {
            id: String(updatedUserRow.id),
            email: String(updatedUserRow.email),
            full_name: String(updatedUserRow.full_name),
            role: updatedUserRow.role === "admin" ? "admin" : "user",
            profession: updatedUserRow.profession ? String(updatedUserRow.profession) : null,
            target_role: updatedUserRow.target_role ? String(updatedUserRow.target_role) : null,
            kvkk_ai_consent: Boolean(updatedUserRow.kvkk_ai_consent),
            kvkk_consent_at: updatedUserRow.kvkk_consent_at
              ? String(updatedUserRow.kvkk_consent_at)
              : null,
            created_at: String(updatedUserRow.created_at),
          }
        : auth.user,
      consents: getLatestConsents(auth.user.id),
    });
  } catch (err) {
    console.error("[api/settings PATCH]", err);
    return NextResponse.json({ error: "Ayarlar kaydedilemedi." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;

  try {
    deleteUserAccountCascade(auth.user.id);
    const res = NextResponse.json({ ok: true, message: "Hesabınız ve tüm verileriniz kalıcı olarak silindi." });
    clearSessionCookie(res);
    return res;
  } catch (err) {
    console.error("[api/settings DELETE]", err);
    return NextResponse.json(
      { error: "Hesap silme işlemi sırasında hata oluştu." },
      { status: 500 }
    );
  }
}
