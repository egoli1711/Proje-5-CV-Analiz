import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { FastAPIError, compareSkills } from "@/lib/fastapi";
import { logAudit } from "@/lib/kvkk";
import type {
  ExtractedCVProfile,
  MarketResearchResult,
  SkillComparisonResult,
  StoredComparison,
} from "@/lib/types";
import { safeJsonParse } from "@/lib/utils";

const compareSchema = z.object({
  version_id: z.string().min(1, "CV sürümü seçilmelidir."),
  research_run_id: z.string().min(1, "Piyasa araştırması kaydı seçilmelidir."),
});

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;

  const db = getDb();
  const rows = db
    .prepare(
      `SELECT c.*, v.file_name AS cv_file_name, m.query AS research_query
       FROM skill_comparisons c
       LEFT JOIN cv_versions v ON v.id = c.version_id
       LEFT JOIN market_research_runs m ON m.id = c.research_run_id
       WHERE c.user_id = ?
       ORDER BY c.created_at DESC`
    )
    .all(auth.user.id);

  const comparisons: StoredComparison[] = rows.map((r) => ({
    id: String(r.id),
    user_id: String(r.user_id),
    version_id: String(r.version_id),
    research_run_id: String(r.research_run_id),
    cv_file_name: r.cv_file_name ? String(r.cv_file_name) : undefined,
    research_query: r.research_query ? String(r.research_query) : undefined,
    match_score: Number(r.match_score),
    result: safeJsonParse<SkillComparisonResult>(String(r.result_json), {} as SkillComparisonResult),
    created_at: String(r.created_at),
  }));

  return NextResponse.json({ comparisons });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = compareSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Geçersiz karşılaştırma isteği." },
        { status: 400 }
      );
    }

    const db = getDb();
    const cvRow = db
      .prepare(
        `SELECT v.id, v.file_name, p.profile_json
         FROM cv_versions v
         INNER JOIN cv_parsed_profiles p ON p.version_id = v.id
         WHERE v.id = ? AND v.user_id = ?`
      )
      .get(parsed.data.version_id, auth.user.id);
    if (!cvRow) {
      return NextResponse.json({ error: "CV sürümü bulunamadı." }, { status: 404 });
    }

    const marketRow = db
      .prepare(
        `SELECT id, query, result_json FROM market_research_runs WHERE id = ? AND user_id = ?`
      )
      .get(parsed.data.research_run_id, auth.user.id);
    if (!marketRow) {
      return NextResponse.json({ error: "Piyasa araştırması kaydı bulunamadı." }, { status: 404 });
    }

    const profile = safeJsonParse<ExtractedCVProfile>(
      String(cvRow.profile_json),
      {} as ExtractedCVProfile
    );
    const research = safeJsonParse<MarketResearchResult>(
      String(marketRow.result_json),
      {} as MarketResearchResult
    );

    const result = await compareSkills(profile, research);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO skill_comparisons (id, user_id, version_id, research_run_id, match_score, result_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      auth.user.id,
      parsed.data.version_id,
      parsed.data.research_run_id,
      result.match_score,
      JSON.stringify(result),
      now
    );

    logAudit(auth.user.id, "SKILL_COMPARISON_RUN", "skill_comparison", id, {
      version_id: parsed.data.version_id,
      research_run_id: parsed.data.research_run_id,
      match_score: result.match_score,
    });

    const stored: StoredComparison = {
      id,
      user_id: auth.user.id,
      version_id: parsed.data.version_id,
      research_run_id: parsed.data.research_run_id,
      cv_file_name: String(cvRow.file_name),
      research_query: String(marketRow.query),
      match_score: result.match_score,
      result,
      created_at: now,
    };

    return NextResponse.json({ comparison: stored }, { status: 201 });
  } catch (err) {
    if (err instanceof FastAPIError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[api/comparison POST]", err);
    return NextResponse.json(
      { error: "Beceri karşılaştırması sırasında hata oluştu." },
      { status: 500 }
    );
  }
}
