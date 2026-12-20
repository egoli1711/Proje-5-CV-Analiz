import crypto from "node:crypto";
import { getDb } from "./db";
import { deleteUserStorageDirs } from "./storage";
import type { AuditLogRecord, ConsentRecord, ConsentType } from "./types";
import { safeJsonParse } from "./utils";

export const KVKK_POLICY_VERSION = "1.0";

export function recordConsent(
  userId: string,
  consentType: ConsentType,
  granted: boolean,
  ipAddress = "127.0.0.1"
): void {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO kvkk_consents (id, user_id, consent_type, granted, version, ip_address, granted_at, revoked_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    userId,
    consentType,
    granted ? 1 : 0,
    KVKK_POLICY_VERSION,
    ipAddress,
    granted ? now : null,
    granted ? null : now
  );

  if (consentType === "ai_transfer") {
    db.prepare(
      `UPDATE users SET kvkk_ai_consent = ?, kvkk_consent_at = ?, updated_at = ? WHERE id = ?`
    ).run(granted ? 1 : 0, granted ? now : null, now, userId);
  }
}

export function hasConsent(userId: string, consentType: ConsentType): boolean {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT granted FROM kvkk_consents
       WHERE user_id = ? AND consent_type = ?
       ORDER BY COALESCE(granted_at, revoked_at) DESC, rowid DESC
       LIMIT 1`
    )
    .get(userId, consentType);

  if (!row) return false;
  return Boolean(row.granted);
}

export function getLatestConsents(userId: string): Record<ConsentType, ConsentRecord | null> {
  const db = getDb();
  const types: ConsentType[] = ["data_processing", "ai_transfer", "market_matching"];
  const result: Record<ConsentType, ConsentRecord | null> = {
    data_processing: null,
    ai_transfer: null,
    market_matching: null,
  };

  for (const t of types) {
    const row = db
      .prepare(
        `SELECT id, user_id, consent_type, granted, version, granted_at, revoked_at
         FROM kvkk_consents
         WHERE user_id = ? AND consent_type = ?
         ORDER BY COALESCE(granted_at, revoked_at) DESC, rowid DESC
         LIMIT 1`
      )
      .get(userId, t);

    if (row) {
      result[t] = {
        id: String(row.id),
        user_id: String(row.user_id),
        consent_type: t,
        granted: Boolean(row.granted),
        version: String(row.version),
        granted_at: row.granted_at ? String(row.granted_at) : null,
        revoked_at: row.revoked_at ? String(row.revoked_at) : null,
      };
    }
  }

  return result;
}

export function logAudit(
  userId: string | null,
  action: string,
  resourceType: string,
  resourceId: string | null = null,
  metadata: Record<string, unknown> = {}
): void {
  try {
    const db = getDb();
    db.prepare(
      `INSERT INTO audit_logs (id, user_id, action, resource_type, resource_id, metadata, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      crypto.randomUUID(),
      userId,
      action,
      resourceType,
      resourceId,
      JSON.stringify(metadata),
      new Date().toISOString()
    );
  } catch {
    // audit failures must never break user flows
  }
}

export function getRecentAuditLogs(limit = 30, userId?: string): AuditLogRecord[] {
  const db = getDb();
  const rows = userId
    ? db
        .prepare(
          `SELECT id, user_id, action, resource_type, resource_id, metadata, created_at
           FROM audit_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`
        )
        .all(userId, limit)
    : db
        .prepare(
          `SELECT id, user_id, action, resource_type, resource_id, metadata, created_at
           FROM audit_logs ORDER BY created_at DESC LIMIT ?`
        )
        .all(limit);

  return rows.map((r) => ({
    id: String(r.id),
    user_id: r.user_id ? String(r.user_id) : null,
    action: String(r.action),
    resource_type: String(r.resource_type),
    resource_id: r.resource_id ? String(r.resource_id) : null,
    metadata: safeJsonParse<Record<string, unknown>>(String(r.metadata || "{}"), {}),
    created_at: String(r.created_at),
  }));
}

export function exportUserData(userId: string): Record<string, unknown> {
  const db = getDb();
  const user = db
    .prepare(
      `SELECT id, email, full_name, role, profession, target_role, kvkk_ai_consent, kvkk_consent_at, created_at
       FROM users WHERE id = ?`
    )
    .get(userId);

  const cvDocuments = db.prepare(`SELECT * FROM cv_documents WHERE user_id = ?`).all(userId);
  const cvVersions = db
    .prepare(
      `SELECT id, document_id, version_number, file_name, file_size_bytes, mime_type, extraction_method, ocr_used, page_count, created_at
       FROM cv_versions WHERE user_id = ?`
    )
    .all(userId);
  const parsedProfiles = db
    .prepare(`SELECT * FROM cv_parsed_profiles WHERE user_id = ?`)
    .all(userId)
    .map((p) => ({
      ...p,
      profile: safeJsonParse(String(p.profile_json), {}),
    }));
  const analyses = db
    .prepare(`SELECT id, version_id, analysis_mode, model_used, career_fit_score, cv_quality_score, technical_score, market_competitiveness_score, growth_potential_score, ats_score, experience_level, result_json, created_at FROM cv_analyses WHERE user_id = ?`)
    .all(userId)
    .map((a) => ({ ...a, result: safeJsonParse(String(a.result_json), {}) }));
  const marketRuns = db
    .prepare(`SELECT id, query, location, data_sufficiency, sufficiency_note, fetched_at, result_json FROM market_research_runs WHERE user_id = ?`)
    .all(userId)
    .map((m) => ({ ...m, result: safeJsonParse(String(m.result_json), {}) }));
  const comparisons = db
    .prepare(`SELECT id, version_id, research_run_id, match_score, result_json, created_at FROM skill_comparisons WHERE user_id = ?`)
    .all(userId)
    .map((c) => ({ ...c, result: safeJsonParse(String(c.result_json), {}) }));
  const roadmaps = db
    .prepare(`SELECT id, version_id, analysis_id, target_role, summary, short_term, mid_term, long_term, created_at, updated_at FROM career_roadmaps WHERE user_id = ?`)
    .all(userId)
    .map((r) => ({
      ...r,
      short_term: safeJsonParse(String(r.short_term), []),
      mid_term: safeJsonParse(String(r.mid_term), []),
      long_term: safeJsonParse(String(r.long_term), []),
    }));
  const reports = db
    .prepare(`SELECT id, version_id, analysis_id, title, file_size_bytes, page_count, created_at FROM pdf_reports WHERE user_id = ?`)
    .all(userId);
  const consents = db.prepare(`SELECT * FROM kvkk_consents WHERE user_id = ? ORDER BY rowid DESC`).all(userId);
  const goals = db.prepare(`SELECT * FROM career_goals WHERE user_id = ?`).all(userId);
  const auditLogs = getRecentAuditLogs(100, userId);

  return {
    exported_at: new Date().toISOString(),
    kvkk_reference: "6698 Sayılı KVKK Madde 11 Veri Taşınabilirliği ve Erişim Hakkı",
    profile: user || null,
    cv_documents: cvDocuments,
    cv_versions: cvVersions,
    cv_parsed_profiles: parsedProfiles,
    cv_analyses: analyses,
    market_research_runs: marketRuns,
    skill_comparisons: comparisons,
    career_roadmaps: roadmaps,
    pdf_reports: reports,
    kvkk_consents: consents,
    career_goals: goals,
    audit_logs: auditLogs,
  };
}

export function deleteUserAccountCascade(userId: string): void {
  const db = getDb();
  // Physical files first
  deleteUserStorageDirs(userId);
  // Delete audit logs for user explicitly so no personal id lingers
  db.prepare(`DELETE FROM audit_logs WHERE user_id = ?`).run(userId);
  // Cascade removes all child records (foreign_keys = ON)
  db.prepare(`DELETE FROM users WHERE id = ?`).run(userId);
}
