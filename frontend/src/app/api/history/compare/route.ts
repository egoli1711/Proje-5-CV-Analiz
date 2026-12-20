import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import type { CVAnalysisResult, StoredAnalysis } from "@/lib/types";
import { safeJsonParse } from "@/lib/utils";

function rowToStored(r: Record<string, unknown>): StoredAnalysis {
  return {
    id: String(r.id),
    user_id: String(r.user_id),
    version_id: String(r.version_id),
    cv_file_name: r.cv_file_name ? String(r.cv_file_name) : undefined,
    version_number: r.version_number ? Number(r.version_number) : undefined,
    analysis_mode: r.analysis_mode === "llm" ? "llm" : "local_nlp_rubric",
    model_used: String(r.model_used),
    career_fit_score: Number(r.career_fit_score),
    cv_quality_score: Number(r.cv_quality_score),
    technical_score: Number(r.technical_score),
    market_competitiveness_score: Number(r.market_competitiveness_score),
    growth_potential_score: Number(r.growth_potential_score),
    ats_score: Number(r.ats_score),
    experience_level: String(r.experience_level || "Belirsiz"),
    result: safeJsonParse<CVAnalysisResult>(String(r.result_json), {} as CVAnalysisResult),
    created_at: String(r.created_at),
  };
}

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;

  const idA = req.nextUrl.searchParams.get("a");
  const idB = req.nextUrl.searchParams.get("b");
  if (!idA || !idB) {
    return NextResponse.json(
      { error: "Karşılaştırmak için iki analiz kimliği ('a' ve 'b') gereklidir." },
      { status: 400 }
    );
  }

  const db = getDb();
  const stmt = db.prepare(
    `SELECT a.*, v.file_name AS cv_file_name, v.version_number
     FROM cv_analyses a
     LEFT JOIN cv_versions v ON v.id = a.version_id
     WHERE a.id = ? AND a.user_id = ?`
  );
  const rowA = stmt.get(idA, auth.user.id);
  const rowB = stmt.get(idB, auth.user.id);

  if (!rowA || !rowB) {
    return NextResponse.json(
      { error: "Seçilen analiz kayıtlarından biri veya ikisi bulunamadı." },
      { status: 404 }
    );
  }

  const a = rowToStored(rowA);
  const b = rowToStored(rowB);

  const deltas = {
    career_fit: Number((b.career_fit_score - a.career_fit_score).toFixed(1)),
    cv_quality: Number((b.cv_quality_score - a.cv_quality_score).toFixed(1)),
    technical: Number((b.technical_score - a.technical_score).toFixed(1)),
    market_competitiveness: Number(
      (b.market_competitiveness_score - a.market_competitiveness_score).toFixed(1)
    ),
    growth_potential: Number((b.growth_potential_score - a.growth_potential_score).toFixed(1)),
    ats: Number((b.ats_score - a.ats_score).toFixed(1)),
  };

  return NextResponse.json({ a, b, deltas });
}
