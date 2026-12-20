import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { FastAPIError, generateReport } from "@/lib/fastapi";
import { logAudit } from "@/lib/kvkk";
import { estimatePdfPageCount, saveUserReport } from "@/lib/storage";
import type {
  CVAnalysisResult,
  CareerRoadmapResult,
  ExtractedCVProfile,
  MarketResearchResult,
  RoadmapItem,
  SkillComparisonResult,
  StoredReport,
} from "@/lib/types";
import { safeJsonParse } from "@/lib/utils";

const reportSchema = z.object({
  version_id: z.string().min(1, "CV sürümü seçilmelidir."),
  analysis_id: z.string().optional().nullable(),
  research_run_id: z.string().optional().nullable(),
  report_title: z.string().trim().max(120).optional().nullable(),
});

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;

  const db = getDb();
  const rows = db
    .prepare(
      `SELECT r.id, r.user_id, r.version_id, r.analysis_id, r.research_run_id, r.title,
              r.file_size_bytes, r.page_count, r.created_at,
              v.file_name AS cv_file_name, v.version_number
       FROM pdf_reports r
       LEFT JOIN cv_versions v ON v.id = r.version_id
       WHERE r.user_id = ?
       ORDER BY r.created_at DESC`
    )
    .all(auth.user.id);

  const reports: StoredReport[] = rows.map((r) => ({
    id: String(r.id),
    user_id: String(r.user_id),
    version_id: r.version_id ? String(r.version_id) : null,
    analysis_id: r.analysis_id ? String(r.analysis_id) : null,
    research_run_id: r.research_run_id ? String(r.research_run_id) : null,
    cv_file_name: r.cv_file_name ? String(r.cv_file_name) : undefined,
    version_number: r.version_number ? Number(r.version_number) : undefined,
    title: String(r.title),
    file_size_bytes: Number(r.file_size_bytes || 0),
    page_count: Number(r.page_count || 1),
    created_at: String(r.created_at),
  }));

  return NextResponse.json({ reports });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = reportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Geçersiz rapor isteği." },
        { status: 400 }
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
        { error: "PDF raporu oluşturmak için önce bu CV sürümü için bir analiz çalıştırın." },
        { status: 400 }
      );
    }
    const analysis = safeJsonParse<CVAnalysisResult>(
      String(analysisRow.result_json),
      {} as CVAnalysisResult
    );

    // Optional latest market research & comparison & roadmap
    const marketRow = parsed.data.research_run_id
      ? db
          .prepare(`SELECT id, result_json FROM market_research_runs WHERE id = ? AND user_id = ?`)
          .get(parsed.data.research_run_id, auth.user.id)
      : db
          .prepare(
            `SELECT id, result_json FROM market_research_runs WHERE user_id = ? ORDER BY fetched_at DESC LIMIT 1`
          )
          .get(auth.user.id);

    const marketResearch = marketRow?.result_json
      ? safeJsonParse<MarketResearchResult | null>(String(marketRow.result_json), null)
      : null;

    const compRow = db
      .prepare(
        `SELECT result_json FROM skill_comparisons WHERE user_id = ? AND version_id = ? ORDER BY created_at DESC LIMIT 1`
      )
      .get(auth.user.id, parsed.data.version_id);
    const comparison = compRow?.result_json
      ? safeJsonParse<SkillComparisonResult | null>(String(compRow.result_json), null)
      : null;

    const roadRow = db
      .prepare(
        `SELECT target_role, summary, short_term, mid_term, long_term, created_at
         FROM career_roadmaps WHERE user_id = ? AND version_id = ? ORDER BY updated_at DESC LIMIT 1`
      )
      .get(auth.user.id, parsed.data.version_id);

    const roadmap: CareerRoadmapResult | null = roadRow
      ? {
          target_role: String(roadRow.target_role),
          summary: String(roadRow.summary || ""),
          short_term: safeJsonParse<RoadmapItem[]>(String(roadRow.short_term || "[]"), []),
          mid_term: safeJsonParse<RoadmapItem[]>(String(roadRow.mid_term || "[]"), []),
          long_term: safeJsonParse<RoadmapItem[]>(String(roadRow.long_term || "[]"), []),
          generated_at: String(roadRow.created_at),
        }
      : null;

    const reportTitle =
      parsed.data.report_title ||
      `CV Analiz Raporu — ${profile.full_name || String(cvRow.file_name).replace(/\.pdf$/i, "")}`;

    const pdfArrayBuf = await generateReport({
      profile,
      analysis,
      market_research: marketResearch,
      comparison,
      roadmap,
      report_title: reportTitle,
    });

    const pdfBuffer = Buffer.from(pdfArrayBuf);
    const saved = saveUserReport(auth.user.id, `${reportTitle}.pdf`, pdfBuffer);
    const pageCount = estimatePdfPageCount(pdfBuffer);
    const reportId = crypto.randomUUID();
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO pdf_reports (
        id, user_id, version_id, analysis_id, research_run_id, title,
        storage_path, file_size_bytes, page_count, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      reportId,
      auth.user.id,
      parsed.data.version_id,
      String(analysisRow.id),
      marketRow?.id ? String(marketRow.id) : null,
      reportTitle,
      saved.storagePath,
      saved.sizeBytes,
      pageCount,
      now
    );

    logAudit(auth.user.id, "PDF_REPORT_GENERATE", "pdf_report", reportId, {
      title: reportTitle,
      file_size_bytes: saved.sizeBytes,
      page_count: pageCount,
    });

    const report: StoredReport = {
      id: reportId,
      user_id: auth.user.id,
      version_id: parsed.data.version_id,
      analysis_id: String(analysisRow.id),
      research_run_id: marketRow?.id ? String(marketRow.id) : null,
      cv_file_name: String(cvRow.file_name),
      version_number: Number(cvRow.version_number),
      title: reportTitle,
      file_size_bytes: saved.sizeBytes,
      page_count: pageCount,
      created_at: now,
    };

    return NextResponse.json({ report }, { status: 201 });
  } catch (err) {
    if (err instanceof FastAPIError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[api/reports POST]", err);
    return NextResponse.json(
      { error: "PDF raporu oluşturulurken hata oluştu." },
      { status: 500 }
    );
  }
}
