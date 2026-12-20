import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { FastAPIError, marketResearch } from "@/lib/fastapi";
import { logAudit } from "@/lib/kvkk";
import type { ExtractedCVProfile, MarketResearchResult, StoredMarketResearch } from "@/lib/types";
import { safeJsonParse } from "@/lib/utils";

const marketSchema = z.object({
  query: z.string().trim().min(2, "Meslek veya pozisyon adı en az 2 karakter olmalıdır.").max(120),
  location: z.string().trim().max(80).optional().default("Türkiye"),
  version_id: z.string().optional().nullable(),
  skills: z.array(z.string()).optional(),
  max_listings: z.number().int().min(1).max(60).optional().default(25),
});

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;

  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, user_id, version_id, query, location, data_sufficiency, sufficiency_note, result_json, fetched_at
       FROM market_research_runs
       WHERE user_id = ?
       ORDER BY fetched_at DESC`
    )
    .all(auth.user.id);

  const runs: StoredMarketResearch[] = rows.map((r) => ({
    id: String(r.id),
    user_id: String(r.user_id),
    version_id: r.version_id ? String(r.version_id) : null,
    query: String(r.query),
    location: String(r.location || "Türkiye"),
    data_sufficiency: (r.data_sufficiency as StoredMarketResearch["data_sufficiency"]) || "unavailable",
    sufficiency_note: String(r.sufficiency_note || ""),
    result: safeJsonParse<MarketResearchResult>(String(r.result_json), {} as MarketResearchResult),
    fetched_at: String(r.fetched_at),
  }));

  return NextResponse.json({ runs });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = marketSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Geçersiz araştırma parametreleri." },
        { status: 400 }
      );
    }

    const db = getDb();
    let skills = parsed.data.skills || [];
    let validVersionId: string | null = null;

    if (parsed.data.version_id) {
      const row = db
        .prepare(
          `SELECT v.id, p.profile_json FROM cv_versions v
           INNER JOIN cv_parsed_profiles p ON p.version_id = v.id
           WHERE v.id = ? AND v.user_id = ?`
        )
        .get(parsed.data.version_id, auth.user.id);
      if (row) {
        validVersionId = String(row.id);
        if (skills.length === 0) {
          const prof = safeJsonParse<Partial<ExtractedCVProfile>>(String(row.profile_json), {});
          skills = [...(prof.technical_skills || []), ...(prof.software_tools || [])].slice(0, 20);
        }
      }
    }

    const result = await marketResearch(
      parsed.data.query,
      parsed.data.location,
      skills,
      parsed.data.max_listings
    );

    const runId = crypto.randomUUID();
    const fetchedAt = result.fetched_at || new Date().toISOString();

    db.prepare(
      `INSERT INTO market_research_runs (
        id, user_id, version_id, query, location, data_sufficiency,
        sufficiency_note, sources_queried, top_demanded_skills,
        official_board_links, result_json, fetched_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      runId,
      auth.user.id,
      validVersionId,
      parsed.data.query,
      parsed.data.location,
      result.data_sufficiency,
      result.sufficiency_note || "",
      JSON.stringify(result.sources_queried || []),
      JSON.stringify(result.top_demanded_skills || []),
      JSON.stringify(result.official_board_links || []),
      JSON.stringify(result),
      fetchedAt
    );

    // Persist real job listings individually
    const insertListing = db.prepare(
      `INSERT INTO job_listings (
        id, research_run_id, user_id, title, company, city, work_mode,
        required_experience, required_skills, education_requirement,
        certificate_expectations, posted_at, days_ago, is_recent, source, url
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const item of result.listings || []) {
      insertListing.run(
        crypto.randomUUID(),
        runId,
        auth.user.id,
        item.title,
        item.company || null,
        item.city || null,
        item.work_mode || null,
        item.required_experience || null,
        JSON.stringify(item.required_skills || []),
        item.education_requirement || null,
        JSON.stringify(item.certificate_expectations || []),
        item.posted_at || null,
        typeof item.days_ago === "number" ? item.days_ago : null,
        item.is_recent ? 1 : 0,
        item.source,
        item.url || null
      );
    }

    logAudit(auth.user.id, "MARKET_RESEARCH_RUN", "market_research", runId, {
      query: parsed.data.query,
      location: parsed.data.location,
      listings_count: result.listings?.length || 0,
      sufficiency: result.data_sufficiency,
    });

    const stored: StoredMarketResearch = {
      id: runId,
      user_id: auth.user.id,
      version_id: validVersionId,
      query: parsed.data.query,
      location: parsed.data.location,
      data_sufficiency: result.data_sufficiency,
      sufficiency_note: result.sufficiency_note,
      result,
      fetched_at: fetchedAt,
    };

    return NextResponse.json({ run: stored }, { status: 201 });
  } catch (err) {
    if (err instanceof FastAPIError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[api/market-research POST]", err);
    return NextResponse.json(
      { error: "Piyasa araştırması sırasında beklenmeyen bir hata oluştu." },
      { status: 500 }
    );
  }
}
