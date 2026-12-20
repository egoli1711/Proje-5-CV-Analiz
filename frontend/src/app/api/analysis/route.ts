import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { FastAPIError, analyzeCv } from "@/lib/fastapi";
import { hasConsent, logAudit } from "@/lib/kvkk";
import type { CVAnalysisResult, ExtractedCVProfile, MarketResearchResult, StoredAnalysis } from "@/lib/types";
import { safeJsonParse } from "@/lib/utils";

const runAnalysisSchema = z.object({
  version_id: z.string().min(1, "CV sürümü seçilmelidir."),
  target_role: z.string().max(120).optional().nullable(),
});

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;

  const versionId = req.nextUrl.searchParams.get("version_id");
  const db = getDb();

  const rows = versionId
    ? db
        .prepare(
          `SELECT a.*, v.file_name AS cv_file_name, v.version_number
           FROM cv_analyses a
           LEFT JOIN cv_versions v ON v.id = a.version_id
           WHERE a.user_id = ? AND a.version_id = ?
           ORDER BY a.created_at DESC`
        )
        .all(auth.user.id, versionId)
    : db
        .prepare(
          `SELECT a.*, v.file_name AS cv_file_name, v.version_number
           FROM cv_analyses a
           LEFT JOIN cv_versions v ON v.id = a.version_id
           WHERE a.user_id = ?
           ORDER BY a.created_at DESC`
        )
        .all(auth.user.id);

  const analyses: StoredAnalysis[] = rows.map((r) => ({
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
  }));

  return NextResponse.json({ analyses });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = runAnalysisSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Geçersiz analiz isteği." },
        { status: 400 }
      );
    }

    // Strict KVKK explicit consent check before AI analysis
    if (!hasConsent(auth.user.id, "ai_transfer")) {
      return NextResponse.json(
        {
          error:
            "CV analizi başlatmak için KVKK Yapay Zekâ Veri İşleme / Aktarım açık rızasını onaylamanız gerekir.",
          code: "KVKK_AI_CONSENT_REQUIRED",
        },
        { status: 403 }
      );
    }

    const db = getDb();
    const cvRow = db
      .prepare(
        `SELECT v.id, v.file_name, v.version_number, p.profile_json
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

    // Pull latest market skills if user ran a market research query before
    const latestMarket = db
      .prepare(
        `SELECT result_json FROM market_research_runs
         WHERE user_id = ? ORDER BY fetched_at DESC LIMIT 1`
      )
      .get(auth.user.id);
    let marketSkills: string[] = [];
    if (latestMarket?.result_json) {
      const m = safeJsonParse<Partial<MarketResearchResult>>(String(latestMarket.result_json), {});
      marketSkills = (m.top_demanded_skills || []).map((s) => s.skill);
    }

    const targetRole = parsed.data.target_role?.trim() || auth.user.target_role || profile.profession || null;
    const analysisResult = await analyzeCv(profile, targetRole, marketSkills);

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const scores = analysisResult.overall_scores;

    db.prepare(
      `INSERT INTO cv_analyses (
        id, user_id, version_id, analysis_mode, model_used,
        career_fit_score, cv_quality_score, technical_score,
        market_competitiveness_score, growth_potential_score, ats_score,
        experience_level, result_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      auth.user.id,
      parsed.data.version_id,
      analysisResult.analysis_mode,
      analysisResult.model_used,
      scores.career_fit,
      scores.cv_quality,
      scores.technical_competency,
      scores.market_competitiveness,
      scores.growth_potential,
      analysisResult.ats_score,
      analysisResult.experience_level,
      JSON.stringify(analysisResult),
      now
    );

    logAudit(auth.user.id, "CV_ANALYSIS_RUN", "cv_analysis", id, {
      version_id: parsed.data.version_id,
      analysis_mode: analysisResult.analysis_mode,
      model_used: analysisResult.model_used,
      career_fit: scores.career_fit,
    });

    const stored: StoredAnalysis = {
      id,
      user_id: auth.user.id,
      version_id: parsed.data.version_id,
      cv_file_name: String(cvRow.file_name),
      version_number: Number(cvRow.version_number),
      analysis_mode: analysisResult.analysis_mode,
      model_used: analysisResult.model_used,
      career_fit_score: scores.career_fit,
      cv_quality_score: scores.cv_quality,
      technical_score: scores.technical_competency,
      market_competitiveness_score: scores.market_competitiveness,
      growth_potential_score: scores.growth_potential,
      ats_score: analysisResult.ats_score,
      experience_level: analysisResult.experience_level,
      result: analysisResult,
      created_at: now,
    };

    return NextResponse.json({ analysis: stored }, { status: 201 });
  } catch (err) {
    if (err instanceof FastAPIError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[api/analysis POST]", err);
    return NextResponse.json(
      { error: "CV analizi çalıştırılırken beklenmeyen bir hata oluştu." },
      { status: 500 }
    );
  }
}
