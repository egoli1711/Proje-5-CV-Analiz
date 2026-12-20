import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { FastAPIError, careerRoadmap } from "@/lib/fastapi";
import { logAudit } from "@/lib/kvkk";
import type {
  CVAnalysisResult,
  CareerRoadmapResult,
  ExtractedCVProfile,
  RoadmapItem,
  SkillComparisonResult,
  StoredRoadmap,
} from "@/lib/types";
import { safeJsonParse } from "@/lib/utils";

const generateSchema = z.object({
  version_id: z.string().min(1, "CV sürümü seçilmelidir."),
  analysis_id: z.string().optional().nullable(),
  comparison_id: z.string().optional().nullable(),
  target_role: z.string().trim().max(120).optional().nullable(),
});

const patchSchema = z.object({
  roadmap_id: z.string().min(1),
  item_id: z.string().min(1),
  completed: z.boolean(),
});

function rowToRoadmap(r: Record<string, unknown>): StoredRoadmap {
  const result: CareerRoadmapResult = {
    target_role: String(r.target_role || ""),
    summary: String(r.summary || ""),
    short_term: safeJsonParse<RoadmapItem[]>(String(r.short_term || "[]"), []),
    mid_term: safeJsonParse<RoadmapItem[]>(String(r.mid_term || "[]"), []),
    long_term: safeJsonParse<RoadmapItem[]>(String(r.long_term || "[]"), []),
    generated_at: String(r.created_at),
  };
  return {
    id: String(r.id),
    user_id: String(r.user_id),
    version_id: r.version_id ? String(r.version_id) : null,
    analysis_id: r.analysis_id ? String(r.analysis_id) : null,
    target_role: result.target_role,
    result,
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  };
}

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;

  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM career_roadmaps WHERE user_id = ? ORDER BY updated_at DESC`)
    .all(auth.user.id);

  return NextResponse.json({ roadmaps: rows.map(rowToRoadmap) });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = generateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Geçersiz yol haritası isteği." },
        { status: 400 }
      );
    }

    const db = getDb();
    const cvRow = db
      .prepare(
        `SELECT v.id, p.profile_json
         FROM cv_versions v
         INNER JOIN cv_parsed_profiles p ON p.version_id = v.id
         WHERE v.id = ? AND v.user_id = ?`
      )
      .get(parsed.data.version_id, auth.user.id);
    if (!cvRow) {
      return NextResponse.json({ error: "CV sürümü bulunamadı." }, { status: 404 });
    }
    const profile = safeJsonParse<ExtractedCVProfile>(
      String(cvRow.profile_json),
      {} as ExtractedCVProfile
    );

    // Resolve analysis (explicit or latest for version/user)
    const analysisRow = parsed.data.analysis_id
      ? db
          .prepare(`SELECT id, result_json FROM cv_analyses WHERE id = ? AND user_id = ?`)
          .get(parsed.data.analysis_id, auth.user.id)
      : db
          .prepare(
            `SELECT id, result_json FROM cv_analyses
             WHERE user_id = ? AND version_id = ?
             ORDER BY created_at DESC LIMIT 1`
          )
          .get(auth.user.id, parsed.data.version_id);

    if (!analysisRow) {
      return NextResponse.json(
        {
          error:
            "Kariyer yol haritası oluşturmak için önce seçili CV sürümünün analizini çalıştırmanız gerekir.",
        },
        { status: 400 }
      );
    }
    const analysis = safeJsonParse<CVAnalysisResult>(
      String(analysisRow.result_json),
      {} as CVAnalysisResult
    );

    // Optional comparison
    let comparison: SkillComparisonResult | null = null;
    const compRow = parsed.data.comparison_id
      ? db
          .prepare(`SELECT result_json FROM skill_comparisons WHERE id = ? AND user_id = ?`)
          .get(parsed.data.comparison_id, auth.user.id)
      : db
          .prepare(
            `SELECT result_json FROM skill_comparisons
             WHERE user_id = ? AND version_id = ?
             ORDER BY created_at DESC LIMIT 1`
          )
          .get(auth.user.id, parsed.data.version_id);
    if (compRow?.result_json) {
      comparison = safeJsonParse<SkillComparisonResult>(String(compRow.result_json), null as unknown as SkillComparisonResult);
    }

    const targetRole = parsed.data.target_role || auth.user.target_role || profile.profession || "Kıdemli Uzman";
    const result = await careerRoadmap(profile, analysis, comparison, targetRole);

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO career_roadmaps (
        id, user_id, version_id, analysis_id, target_role, summary,
        short_term, mid_term, long_term, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      auth.user.id,
      parsed.data.version_id,
      String(analysisRow.id),
      result.target_role,
      result.summary || "",
      JSON.stringify(result.short_term || []),
      JSON.stringify(result.mid_term || []),
      JSON.stringify(result.long_term || []),
      now,
      now
    );

    logAudit(auth.user.id, "ROADMAP_GENERATE", "career_roadmap", id, {
      target_role: result.target_role,
    });

    return NextResponse.json(
      {
        roadmap: {
          id,
          user_id: auth.user.id,
          version_id: parsed.data.version_id,
          analysis_id: String(analysisRow.id),
          target_role: result.target_role,
          result: { ...result, generated_at: now },
          created_at: now,
          updated_at: now,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof FastAPIError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[api/roadmap POST]", err);
    return NextResponse.json(
      { error: "Kariyer yol haritası oluşturulurken hata oluştu." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Geçersiz güncelleme verisi." }, { status: 400 });
    }

    const db = getDb();
    const row = db
      .prepare(`SELECT * FROM career_roadmaps WHERE id = ? AND user_id = ?`)
      .get(parsed.data.roadmap_id, auth.user.id);
    if (!row) {
      return NextResponse.json({ error: "Yol haritası bulunamadı." }, { status: 404 });
    }

    const toggleList = (items: RoadmapItem[]) =>
      items.map((item) =>
        item.id === parsed.data.item_id ? { ...item, completed: parsed.data.completed } : item
      );

    const shortTerm = toggleList(safeJsonParse<RoadmapItem[]>(String(row.short_term || "[]"), []));
    const midTerm = toggleList(safeJsonParse<RoadmapItem[]>(String(row.mid_term || "[]"), []));
    const longTerm = toggleList(safeJsonParse<RoadmapItem[]>(String(row.long_term || "[]"), []));
    const now = new Date().toISOString();

    db.prepare(
      `UPDATE career_roadmaps
       SET short_term = ?, mid_term = ?, long_term = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      JSON.stringify(shortTerm),
      JSON.stringify(midTerm),
      JSON.stringify(longTerm),
      now,
      parsed.data.roadmap_id,
      auth.user.id
    );

    const updatedRow = {
      ...row,
      short_term: JSON.stringify(shortTerm),
      mid_term: JSON.stringify(midTerm),
      long_term: JSON.stringify(longTerm),
      updated_at: now,
    };
    return NextResponse.json({ roadmap: rowToRoadmap(updatedRow) });
  } catch (err) {
    console.error("[api/roadmap PATCH]", err);
    return NextResponse.json({ error: "Adım durumu güncellenemedi." }, { status: 500 });
  }
}
