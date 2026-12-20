import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { FastAPIError, extractPdf } from "@/lib/fastapi";
import { logAudit } from "@/lib/kvkk";
import { deleteStoredFile, saveUserUpload } from "@/lib/storage";
import type { CVVersionSummary, ExtractedCVProfile } from "@/lib/types";
import { safeJsonParse } from "@/lib/utils";

const MAX_MB = Number(process.env.MAX_UPLOAD_SIZE_MB || 10);
const MAX_BYTES = MAX_MB * 1024 * 1024;

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;

  const db = getDb();
  const rows = db
    .prepare(
      `SELECT v.id, v.document_id, d.title AS document_title, v.version_number, v.file_name,
              v.file_size_bytes, v.mime_type, v.extraction_method, v.ocr_used, v.page_count,
              v.created_at, p.profile_json, p.user_confirmed, p.confirmed_at
       FROM cv_versions v
       INNER JOIN cv_documents d ON d.id = v.document_id
       LEFT JOIN cv_parsed_profiles p ON p.version_id = v.id
       WHERE v.user_id = ?
       ORDER BY v.created_at DESC`
    )
    .all(auth.user.id);

  const items: CVVersionSummary[] = rows.map((r) => {
    const profile = safeJsonParse<Partial<ExtractedCVProfile>>(
      r.profile_json ? String(r.profile_json) : null,
      {}
    );
    const skillCount =
      (Array.isArray(profile.technical_skills) ? profile.technical_skills.length : 0) +
      (Array.isArray(profile.software_tools) ? profile.software_tools.length : 0);
    return {
      id: String(r.id),
      document_id: String(r.document_id),
      document_title: String(r.document_title || "Özgeçmiş"),
      version_number: Number(r.version_number || 1),
      file_name: String(r.file_name),
      file_size_bytes: Number(r.file_size_bytes || 0),
      mime_type: String(r.mime_type || "application/pdf"),
      extraction_method: String(r.extraction_method || "text"),
      ocr_used: Boolean(r.ocr_used),
      page_count: Number(r.page_count || 1),
      user_confirmed: Boolean(r.user_confirmed),
      confirmed_at: r.confirmed_at ? String(r.confirmed_at) : null,
      created_at: String(r.created_at),
      profile_summary: {
        full_name: profile.full_name ?? null,
        profession: profile.profession ?? null,
        specialization: profile.specialization ?? null,
        skill_count: skillCount,
        missing_count: Array.isArray(profile.missing_fields) ? profile.missing_fields.length : 0,
      },
    };
  });

  return NextResponse.json({ versions: items });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;

  let savedPath: string | null = null;
  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const documentIdInput = formData.get("document_id");
    const documentTitleInput = formData.get("title");

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "Lütfen bir PDF dosyası seçin." }, { status: 400 });
    }

    if (!file.name.toLowerCase().endsWith(".pdf")) {
      return NextResponse.json(
        { error: "Yalnızca .pdf uzantılı dosyalar kabul edilmektedir." },
        { status: 400 }
      );
    }

    if (file.size <= 0) {
      return NextResponse.json({ error: "Yüklenen dosya boş görünüyor." }, { status: 400 });
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: `Dosya boyutu maksimum ${MAX_MB} MB sınırını aşıyor.` },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Verify PDF magic header %PDF-
    const magic = buffer.subarray(0, 5).toString("ascii");
    if (magic !== "%PDF-") {
      return NextResponse.json(
        { error: "Geçersiz PDF içeriği. Dosya gerçek bir PDF formatında olmalıdır." },
        { status: 400 }
      );
    }

    // Call FastAPI extractor first so we don't leave orphan records if backend is down or PDF is corrupted
    const extracted = await extractPdf(buffer, file.name);

    // Persist physical file privately
    const saved = saveUserUpload(auth.user.id, file.name, buffer);
    savedPath = saved.storagePath;

    const db = getDb();
    const now = new Date().toISOString();

    let documentId =
      typeof documentIdInput === "string" && documentIdInput.trim()
        ? documentIdInput.trim()
        : "";
    let nextVersionNumber = 1;
    let docTitle =
      typeof documentTitleInput === "string" && documentTitleInput.trim()
        ? documentTitleInput.trim().slice(0, 120)
        : extracted.full_name
          ? `${extracted.full_name} - CV`
          : file.name.replace(/\.pdf$/i, "");

    if (documentId) {
      const existingDoc = db
        .prepare(`SELECT id, title FROM cv_documents WHERE id = ? AND user_id = ?`)
        .get(documentId, auth.user.id);
      if (!existingDoc) {
        documentId = "";
      } else {
        docTitle = String(existingDoc.title);
        const maxVer = db
          .prepare(`SELECT MAX(version_number) AS max_v FROM cv_versions WHERE document_id = ?`)
          .get(documentId);
        nextVersionNumber = Number(maxVer?.max_v || 0) + 1;
      }
    }

    if (!documentId) {
      // Check if user already has an active document and treat new upload as new version if no doc specified
      const existingActive = db
        .prepare(
          `SELECT id, title FROM cv_documents WHERE user_id = ? AND is_active = 1 ORDER BY updated_at DESC LIMIT 1`
        )
        .get(auth.user.id);

      if (existingActive && !documentTitleInput) {
        documentId = String(existingActive.id);
        docTitle = String(existingActive.title);
        const maxVer = db
          .prepare(`SELECT MAX(version_number) AS max_v FROM cv_versions WHERE document_id = ?`)
          .get(documentId);
        nextVersionNumber = Number(maxVer?.max_v || 0) + 1;
      } else {
        documentId = crypto.randomUUID();
        db.prepare(
          `INSERT INTO cv_documents (id, user_id, title, current_version_id, is_active, created_at, updated_at)
           VALUES (?, ?, ?, NULL, 1, ?, ?)`
        ).run(documentId, auth.user.id, docTitle, now, now);
      }
    }

    const versionId = crypto.randomUUID();
    db.prepare(
      `INSERT INTO cv_versions (
        id, document_id, user_id, version_number, file_name, storage_path,
        file_size_bytes, mime_type, sha256_hash, extraction_method, ocr_used,
        page_count, raw_text, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'application/pdf', ?, ?, ?, ?, ?, ?)`
    ).run(
      versionId,
      documentId,
      auth.user.id,
      nextVersionNumber,
      file.name.slice(0, 180),
      saved.storagePath,
      file.size,
      saved.sha256,
      extracted.extraction_method || "text",
      extracted.ocr_used ? 1 : 0,
      extracted.page_count || 1,
      extracted.raw_text || "",
      now
    );

    db.prepare(`UPDATE cv_documents SET current_version_id = ?, updated_at = ? WHERE id = ?`).run(
      versionId,
      now,
      documentId
    );

    db.prepare(
      `INSERT INTO cv_parsed_profiles (
        id, version_id, user_id, profile_json, field_confidence,
        missing_fields, uncertain_fields, user_confirmed, confirmed_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, ?)`
    ).run(
      crypto.randomUUID(),
      versionId,
      auth.user.id,
      JSON.stringify(extracted),
      JSON.stringify(extracted.field_confidence || {}),
      JSON.stringify(extracted.missing_fields || []),
      JSON.stringify(extracted.uncertain_fields || []),
      now
    );

    // Update user profession hint if empty
    if (extracted.profession && !auth.user.profession) {
      db.prepare(`UPDATE users SET profession = ?, updated_at = ? WHERE id = ?`).run(
        extracted.profession,
        now,
        auth.user.id
      );
    }

    logAudit(auth.user.id, "CV_UPLOAD", "cv_version", versionId, {
      file_name: file.name,
      version_number: nextVersionNumber,
      ocr_used: extracted.ocr_used,
      page_count: extracted.page_count,
    });

    return NextResponse.json(
      {
        version: {
          id: versionId,
          document_id: documentId,
          document_title: docTitle,
          version_number: nextVersionNumber,
          file_name: file.name,
          file_size_bytes: file.size,
          mime_type: "application/pdf",
          extraction_method: extracted.extraction_method,
          ocr_used: extracted.ocr_used,
          page_count: extracted.page_count,
          user_confirmed: false,
          confirmed_at: null,
          created_at: now,
          raw_text: extracted.raw_text,
          parsed_profile: extracted,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    if (savedPath) deleteStoredFile(savedPath);
    if (err instanceof FastAPIError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[api/cvs POST]", err);
    return NextResponse.json(
      { error: "CV yükleme ve ayrıştırma sırasında hata oluştu." },
      { status: 500 }
    );
  }
}
