import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getRecentAuditLogs } from "@/lib/kvkk";
import type {
  CVAnalysisResult,
  CVVersionSummary,
  DashboardPayload,
  MarketResearchResult,
  SkillComparisonResult,
} from "@/lib/types";
import { formatDateTR, safeJsonParse } from "@/lib/utils";

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;

  const db = getDb();
  const uid = auth.user.id;

  // Latest active CV version
  const cvRow = db
    .prepare(
      `SELECT v.id, v.document_id, d.title AS document_title, v.version_number, v.file_name,
              v.file_size_bytes, v.mime_type, v.extraction_method, v.ocr_used, v.page_count,
              v.created_at, p.user_confirmed, p.confirmed_at
       FROM cv_versions v
       INNER JOIN cv_documents d ON d.id = v.document_id
       LEFT JOIN cv_parsed_profiles p ON p.version_id = v.id
       WHERE v.user_id = ?
       ORDER BY v.created_at DESC
       LIMIT 1`
    )
    .get(uid);

  const activeCv: CVVersionSummary | null = cvRow
    ? {
        id: String(cvRow.id),
        document_id: String(cvRow.document_id),
        document_title: String(cvRow.document_title || "Özgeçmiş"),
        version_number: Number(cvRow.version_number || 1),
        file_name: String(cvRow.file_name),
        file_size_bytes: Number(cvRow.file_size_bytes || 0),
        mime_type: String(cvRow.mime_type || "application/pdf"),
        extraction_method: String(cvRow.extraction_method || "text"),
        ocr_used: Boolean(cvRow.ocr_used),
        page_count: Number(cvRow.page_count || 1),
        user_confirmed: Boolean(cvRow.user_confirmed),
        confirmed_at: cvRow.confirmed_at ? String(cvRow.confirmed_at) : null,
        created_at: String(cvRow.created_at),
      }
    : null;

  // All analyses for user (ordered ascending for progression chart)
  const analysisRows = db
    .prepare(
      `SELECT id, analysis_mode, career_fit_score, cv_quality_score, technical_score,
              market_competitiveness_score, growth_potential_score, ats_score,
              experience_level, result_json, created_at
       FROM cv_analyses
       WHERE user_id = ?
       ORDER BY created_at ASC`
    )
    .all(uid);

  const totalAnalyses = analysisRows.length;
  const latestAnalysisRow = totalAnalyses > 0 ? analysisRows[totalAnalyses - 1] : null;
  const latestAnalysis = latestAnalysisRow
    ? safeJsonParse<CVAnalysisResult | null>(String(latestAnalysisRow.result_json), null)
    : null;

  // Latest market research
  const marketRow = db
    .prepare(
      `SELECT fetched_at, result_json FROM market_research_runs
       WHERE user_id = ? ORDER BY fetched_at DESC LIMIT 1`
    )
    .get(uid);
  const latestMarket = marketRow?.result_json
    ? safeJsonParse<MarketResearchResult | null>(String(marketRow.result_json), null)
    : null;

  // Latest skill comparison
  const compRow = db
    .prepare(
      `SELECT match_score, result_json FROM skill_comparisons
       WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`
    )
    .get(uid);
  const latestComp = compRow?.result_json
    ? safeJsonParse<SkillComparisonResult | null>(String(compRow.result_json), null)
    : null;

  // Chart 1: Genel Kariyer Performans Grafiği
  const careerPerformance = latestAnalysisRow
    ? [
        { metric: "Kariyer Uyumu", skor: Number(latestAnalysisRow.career_fit_score), hedef: 85 },
        { metric: "CV Kalitesi", skor: Number(latestAnalysisRow.cv_quality_score), hedef: 85 },
        { metric: "Teknik Yetkinlik", skor: Number(latestAnalysisRow.technical_score), hedef: 80 },
        {
          metric: "Piyasa Rekabeti",
          skor: Number(latestAnalysisRow.market_competitiveness_score),
          hedef: 80,
        },
        { metric: "Gelişim Potansiyeli", skor: Number(latestAnalysisRow.growth_potential_score), hedef: 85 },
        { metric: "ATS Uyumluluğu", skor: Number(latestAnalysisRow.ats_score), hedef: 85 },
      ]
    : [];

  // Chart 2: Yetkinlik Radar Grafiği (6 dimensions from professional_competency)
  const profComp = latestAnalysis?.professional_competency;
  const competencyRadar = profComp
    ? [
        { subject: "Mesleki", skor: profComp.mesleki_yeterlilik?.score ?? 0, tam: 100 },
        { subject: "Teknik", skor: profComp.teknik_bilgi?.score ?? 0, tam: 100 },
        { subject: "Deneyim", skor: profComp.deneyim_seviyesi?.score ?? 0, tam: 100 },
        { subject: "Uzmanlık", skor: profComp.uzmanlik_derinligi?.score ?? 0, tam: 100 },
        { subject: "Sektör", skor: profComp.sektorel_bilgi?.score ?? 0, tam: 100 },
        { subject: "Proje", skor: profComp.proje_deneyimi?.score ?? 0, tam: 100 },
      ]
    : [];

  // Chart 3: CV ve Piyasa Becerileri Karşılaştırması
  let cvVsMarket: Array<{ skill: string; cv: number; piyasa: number }> = [];
  if (latestMarket?.top_demanded_skills?.length) {
    const existingLower = new Set(
      (latestComp?.existing_skills || []).map((s) => s.toLowerCase())
    );
    cvVsMarket = latestMarket.top_demanded_skills.slice(0, 8).map((item) => ({
      skill: item.skill,
      piyasa: Math.round(item.frequency_pct),
      cv: existingLower.has(item.skill.toLowerCase()) ? Math.round(item.frequency_pct) : 0,
    }));
  } else if (latestComp?.existing_skills?.length || latestComp?.missing_skills?.length) {
    const matched = (latestComp.existing_skills || []).slice(0, 4).map((s) => ({
      skill: s,
      cv: 100,
      piyasa: 80,
    }));
    const missing = (latestComp.missing_skills || []).slice(0, 4).map((m) => ({
      skill: m.skill,
      cv: 0,
      piyasa: Math.round(m.frequency_pct || 60),
    }));
    cvVsMarket = [...matched, ...missing];
  }

  // Chart 4: Güçlü ve Zayıf Yönler Grafiği
  const strengthsWeaknesses: Array<{ name: string; skor: number; tip: "Güçlü" | "Geliştirilmeli" }> =
    [];
  if (latestAnalysis?.cv_quality) {
    const q = latestAnalysis.cv_quality;
    const entries: Array<[string, number]> = [
      ["Düzen ve Biçim", q.duzen?.score ?? 0],
      ["İçerik Bütünlüğü", q.icerik_butunlugu?.score ?? 0],
      ["Dil ve Anlatım", q.dil_ve_anlatim?.score ?? 0],
      ["ATS Uyumluluğu", q.ats_uyumlulugu?.score ?? 0],
      ["Anahtar Kelimeler", q.anahtar_kelime_kullanimi?.score ?? 0],
      ["Ölçülebilir Başarı", q.olculebilir_basari_ifadeleri?.score ?? 0],
      ["Bölüm Tamamlığı", q.eksik_bolumler?.score ?? 0],
    ];
    entries
      .sort((a, b) => b[1] - a[1])
      .forEach(([name, skor]) => {
        strengthsWeaknesses.push({
          name,
          skor,
          tip: skor >= 65 ? "Güçlü" : "Geliştirilmeli",
        });
      });
  }

  // Chart 5: Mesleki Talep Dağılımı
  const marketDemandDistribution =
    latestMarket?.demand_distribution?.length
      ? latestMarket.demand_distribution
      : latestMarket?.top_demanded_skills?.slice(0, 6).map((s) => ({
          name: s.skill,
          value: s.frequency_count,
        })) || [];

  // Chart 6: Kariyer Gelişim Grafiği (history)
  const careerProgression = analysisRows.map((row, idx) => ({
    date: String(row.created_at),
    label: `#${idx + 1} (${formatDateTR(String(row.created_at))})`,
    uyum: Number(row.career_fit_score),
    kalite: Number(row.cv_quality_score),
    teknik: Number(row.technical_score),
    ats: Number(row.ats_score),
  }));

  const payload: DashboardPayload = {
    kpis: {
      total_analyses: totalAnalyses,
      last_analysis_date: latestAnalysisRow ? String(latestAnalysisRow.created_at) : null,
      career_fit_score: latestAnalysisRow ? Number(latestAnalysisRow.career_fit_score) : null,
      cv_quality_score: latestAnalysisRow ? Number(latestAnalysisRow.cv_quality_score) : null,
      technical_competency_score: latestAnalysisRow
        ? Number(latestAnalysisRow.technical_score)
        : null,
      market_competitiveness_score: latestAnalysisRow
        ? Number(latestAnalysisRow.market_competitiveness_score)
        : null,
      growth_potential_score: latestAnalysisRow
        ? Number(latestAnalysisRow.growth_potential_score)
        : null,
      last_research_date: marketRow?.fetched_at ? String(marketRow.fetched_at) : null,
    },
    charts: {
      career_performance: careerPerformance,
      competency_radar: competencyRadar,
      cv_vs_market: cvVsMarket,
      strengths_weaknesses: strengthsWeaknesses,
      market_demand_distribution: marketDemandDistribution,
      career_progression: careerProgression,
    },
    has_cv: Boolean(activeCv),
    has_analysis: Boolean(latestAnalysisRow),
    has_market_research: Boolean(marketRow),
    has_comparison: Boolean(compRow),
    latest_analysis_mode: latestAnalysisRow ? String(latestAnalysisRow.analysis_mode) : null,
    latest_experience_level: latestAnalysisRow
      ? String(latestAnalysisRow.experience_level || "Belirsiz")
      : null,
    latest_ats_score: latestAnalysisRow ? Number(latestAnalysisRow.ats_score) : null,
    active_cv: activeCv,
    recent_activities: getRecentAuditLogs(8, uid),
  };

  return NextResponse.json(payload);
}
