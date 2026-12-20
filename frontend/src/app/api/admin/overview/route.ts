import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getDataMode, getDb, isSupabaseConfigured } from "@/lib/db";
import { checkHealth } from "@/lib/fastapi";
import { getRecentAuditLogs } from "@/lib/kvkk";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth.error) return auth.error;

  const db = getDb();
  const count = (table: string): number => {
    const row = db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get();
    return Number(row?.c || 0);
  };

  const aiConsentUsers = Number(
    db.prepare(`SELECT COUNT(*) AS c FROM users WHERE kvkk_ai_consent = 1`).get()?.c || 0
  );
  const seedUsers = Number(
    db.prepare(`SELECT COUNT(*) AS c FROM users WHERE is_local_seed = 1`).get()?.c || 0
  );

  const usersList = db
    .prepare(
      `SELECT id, email, full_name, role, kvkk_ai_consent, is_local_seed, created_at
       FROM users ORDER BY created_at DESC LIMIT 25`
    )
    .all()
    .map((u) => ({
      id: String(u.id),
      email: String(u.email),
      full_name: String(u.full_name),
      role: String(u.role),
      kvkk_ai_consent: Boolean(u.kvkk_ai_consent),
      is_local_seed: Boolean(u.is_local_seed),
      created_at: String(u.created_at),
    }));

  const fastapi = await checkHealth();

  return NextResponse.json({
    metrics: {
      total_users: count("users"),
      seed_users: seedUsers,
      ai_consent_users: aiConsentUsers,
      total_cvs: count("cv_versions"),
      total_analyses: count("cv_analyses"),
      total_market_runs: count("market_research_runs"),
      total_job_listings: count("job_listings"),
      total_comparisons: count("skill_comparisons"),
      total_roadmaps: count("career_roadmaps"),
      total_reports: count("pdf_reports"),
    },
    system: {
      data_mode: getDataMode(),
      supabase_configured: isSupabaseConfigured(),
      fastapi_health: fastapi,
    },
    users: usersList,
    recent_audit_logs: getRecentAuditLogs(40),
  });
}
