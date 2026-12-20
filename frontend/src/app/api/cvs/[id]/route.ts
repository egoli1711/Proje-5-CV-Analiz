import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { logAudit } from "@/lib/kvkk";
import { deleteStoredFile } from "@/lib/storage";
import type { ExtractedCVProfile } from "@/lib/types";
import { safeJsonParse } from "@/lib/utils";

type RouteCtx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, ctx: RouteCtx) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;
  const { id } = await ctx.params;

  const db = getDb();
  const row = db
    .prepare(
      `SELECT v.id, v.document_id, d.title AS document_title, v.version_number, v.file_name,
              v.file_size_bytes, v.mime_type, v.extraction_method, v.ocr_used, v.page_count,
              v.raw_text, v.created_at, p.profile_json, p.user_confirmed, p.confirmed_at
       FROM cv_versions v
       INNER JOIN cv_documents d ON d.id = v.document_id
       LEFT JOIN cv_parsed_profiles p ON p.version_id = v.id
       WHERE v.id = ? AND v.user_id = ?`
    )
    .get(id, auth.user.id);

  if (!row) {
    return NextResponse.json({ error: "CV sürümü bulunamadı." }, { status: 404 });
  }

  const profile = safeJsonParse<ExtractedCVProfile | null>(
    row.profile_json ? String(row.profile_json) : null,
    null
  );

  return NextResponse.json({
    version: {
      id: String(row.id),
      document_id: String(row.document_id),
      document_title: String(row.document_title || "Özgeçmiş"),
      version_number: Number(row.version_number || 1),
      file_name: String(row.file_name),
      file_size_bytes: Number(row.file_size_bytes || 0),
      mime_type: String(row.mime_type || "application/pdf"),
      extraction_method: String(row.extraction_method || "text"),
      ocr_used: Boolean(row.ocr_used),
      page_count: Number(row.page_count || 1),
      user_confirmed: Boolean(row.user_confirmed),
      confirmed_at: row.confirmed_at ? String(row.confirmed_at) : null,
      created_at: String(row.created_at),
      raw_text: String(row.raw_text || ""),
      parsed_profile: profile,
    },
  });
}

export async function PATCH(req: NextRequest, ctx: RouteCtx) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;
  const { id } = await ctx.params;

  const db = getDb();
  const existing = db
    .prepare(
      `SELECT v.id, p.profile_json
       FROM cv_versions v
       INNER JOIN cv_parsed_profiles p ON p.version_id = v.id
       WHERE v.id = ? AND v.user_id = ?`
    )
    .get(id, auth.user.id);

  if (!existing) {
    return NextResponse.json({ error: "CV sürümü bulunamadı." }, { status: 404 });
  }

  try {
    const body = (await req.json()) as {
      parsed_profile?: Partial<ExtractedCVProfile>;
      confirm?: boolean;
    };

    if (!body.parsed_profile || typeof body.parsed_profile !== "object") {
      return NextResponse.json({ error: "Güncellenecek profil verisi eksik." }, { status: 400 });
    }

    const currentProfile = safeJsonParse<ExtractedCVProfile>(
      String(existing.profile_json),
      {} as ExtractedCVProfile
    );
    const updated: ExtractedCVProfile = {
      ...currentProfile,
      ...body.parsed_profile,
      // preserve immutable extraction metadata unless explicitly provided
      raw_text: currentProfile.raw_text ?? "",
      raw_text_preview: currentProfile.raw_text_preview ?? "",
      extraction_method: currentProfile.extraction_method ?? "text",
      ocr_used: currentProfile.ocr_used ?? false,
      ocr_available: currentProfile.ocr_available ?? false,
      ocr_note: currentProfile.ocr_note ?? null,
      page_count: currentProfile.page_count ?? 1,
      char_count: currentProfile.char_count ?? 0,
    };

    // Recompute missing_fields cleanly based on user edits
    const missing: string[] = [];
    if (!updated.full_name?.trim()) missing.push("full_name");
    if (!updated.profession?.trim()) missing.push("profession");
    if (!updated.specialization?.trim()) missing.push("specialization");
    if (!updated.education?.length) missing.push("education");
    if (!updated.work_experience?.length) missing.push("work_experience");
    if (!updated.technical_skills?.length) missing.push("technical_skills");
    if (!updated.software_tools?.length) missing.push("software_tools");
    if (!updated.certificates?.length) missing.push("certificates");
    if (!updated.languages?.length) missing.push("languages");
    if (!updated.projects?.length) missing.push("projects");
    if (!updated.management_skills?.length) missing.push("management_skills");
    if (!updated.soft_skills?.length) missing.push("soft_skills");
    updated.missing_fields = missing;

    const now = new Date().toISOString();
    const confirmed = body.confirm !== false;

    db.prepare(
      `UPDATE cv_parsed_profiles
       SET profile_json = ?, missing_fields = ?, user_confirmed = ?, confirmed_at = ?, updated_at = ?
       WHERE version_id = ? AND user_id = ?`
    ).run(
      JSON.stringify(updated),
      JSON.stringify(missing),
      confirmed ? 1 : 0,
      confirmed ? now : null,
      now,
      id,
      auth.user.id
    );

    if (updated.profession) {
      db.prepare(`UPDATE users SET profession = ?, updated_at = ? WHERE id = ?`).run(
        updated.profession,
        now,
        auth.user.id
      );
    }

    logAudit(auth.user.id, "CV_PROFILE_UPDATE", "cv_version", id, { confirmed });

    return NextResponse.json({
      ok: true,
      user_confirmed: confirmed,
      confirmed_at: confirmed ? now : null,
      parsed_profile: updated,
    });
  } catch (err) {
    console.error("[api/cvs/[id] PATCH]", err);
    return NextResponse.json({ error: "CV bilgileri kaydedilemedi." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, ctx: RouteCtx) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;
  const { id } = await ctx.params;

  const db = getDb();
  const row = db
    .prepare(`SELECT id, document_id, storage_path, file_name FROM cv_versions WHERE id = ? AND user_id = ?`)
    .get(id, auth.user.id);

  if (!row) {
    return NextResponse.json({ error: "CV sürümü bulunamadı." }, { status: 404 });
  }

  deleteStoredFile(String(row.storage_path));
  db.prepare(`DELETE FROM cv_versions WHERE id = ? AND user_id = ?`).run(id, auth.user.id);

  // If document has no versions left, clean it up; else point current_version_id to latest remaining
  const docId = String(row.document_id);
  const latest = db
    .prepare(
      `SELECT id FROM cv_versions WHERE document_id = ? AND user_id = ? ORDER BY version_number DESC LIMIT 1`
    )
    .get(docId, auth.user.id);

  if (!latest) {
    db.prepare(`DELETE FROM cv_documents WHERE id = ? AND user_id = ?`).run(docId, auth.user.id);
  } else {
    db.prepare(`UPDATE cv_documents SET current_version_id = ?, updated_at = ? WHERE id = ?`).run(
      String(latest.id),
      new Date().toISOString(),
      docId
    );
  }

  logAudit(auth.user.id, "CV_DELETE", "cv_version", id, { file_name: String(row.file_name) });
  return NextResponse.json({ ok: true });
}
