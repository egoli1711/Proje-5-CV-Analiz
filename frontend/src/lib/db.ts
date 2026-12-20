import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { DataMode } from "./types";
import { getDataRoot } from "./storage";

// Minimal typed surface for Node.js built-in node:sqlite DatabaseSync
export interface SqliteStatement {
  run(...params: Array<string | number | bigint | Uint8Array | null>): {
    changes: number | bigint;
    lastInsertRowid: number | bigint;
  };
  get(...params: Array<string | number | bigint | Uint8Array | null>): Record<string, unknown> | undefined;
  all(...params: Array<string | number | bigint | Uint8Array | null>): Array<Record<string, unknown>>;
}

export interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

const globalForDb = globalThis as unknown as {
  __cviSqlite?: SqliteDatabase;
  __cviSeeded?: boolean;
  __cviSupabase?: SupabaseClient;
};

export function getDataMode(): DataMode {
  const configured = (process.env.DATA_MODE || "auto").toLowerCase();
  const hasSupabase =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.startsWith("http")) &&
    Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());

  if (configured === "local") return "local";
  if (configured === "supabase") return hasSupabase ? "supabase" : "local";
  return hasSupabase ? "supabase" : "local";
}

export function isSupabaseConfigured(): boolean {
  return (
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.startsWith("http")) &&
    Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim())
  );
}

export function getSupabaseAdmin(): SupabaseClient | null {
  if (getDataMode() !== "supabase") return null;
  if (!globalForDb.__cviSupabase) {
    globalForDb.__cviSupabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: { persistSession: false, autoRefreshToken: false },
      }
    );
  }
  return globalForDb.__cviSupabase;
}

function hashPasswordSyncForSeed(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

function openSqlite(): SqliteDatabase {
  const req = createRequire(import.meta.url);
  const sqliteModule = req("node:sqlite") as {
    DatabaseSync: new (filePath: string) => SqliteDatabase;
  };
  const dbPath = path.join(getDataRoot(), "cv_intelligence.db");
  const db = new sqliteModule.DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  return db;
}

function initSchema(db: SqliteDatabase): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
      profession TEXT,
      target_role TEXT,
      kvkk_ai_consent INTEGER NOT NULL DEFAULT 0,
      kvkk_consent_at TEXT,
      is_local_seed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cv_documents (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT 'Özgeçmiş',
      current_version_id TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS cv_versions (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      version_number INTEGER NOT NULL DEFAULT 1,
      file_name TEXT NOT NULL,
      storage_path TEXT NOT NULL,
      file_size_bytes INTEGER NOT NULL DEFAULT 0,
      mime_type TEXT NOT NULL DEFAULT 'application/pdf',
      sha256_hash TEXT NOT NULL,
      extraction_method TEXT NOT NULL DEFAULT 'text',
      ocr_used INTEGER NOT NULL DEFAULT 0,
      page_count INTEGER NOT NULL DEFAULT 1,
      raw_text TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (document_id) REFERENCES cv_documents(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS cv_parsed_profiles (
      id TEXT PRIMARY KEY,
      version_id TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL,
      profile_json TEXT NOT NULL,
      field_confidence TEXT NOT NULL DEFAULT '{}',
      missing_fields TEXT NOT NULL DEFAULT '[]',
      uncertain_fields TEXT NOT NULL DEFAULT '[]',
      user_confirmed INTEGER NOT NULL DEFAULT 0,
      confirmed_at TEXT,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (version_id) REFERENCES cv_versions(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS cv_analyses (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      version_id TEXT NOT NULL,
      analysis_mode TEXT NOT NULL DEFAULT 'local_nlp_rubric',
      model_used TEXT NOT NULL DEFAULT 'local-turkish-rubric-v1',
      career_fit_score REAL NOT NULL,
      cv_quality_score REAL NOT NULL,
      technical_score REAL NOT NULL,
      market_competitiveness_score REAL NOT NULL,
      growth_potential_score REAL NOT NULL,
      ats_score REAL NOT NULL,
      experience_level TEXT NOT NULL DEFAULT 'Belirsiz',
      result_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (version_id) REFERENCES cv_versions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS market_research_runs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      version_id TEXT,
      query TEXT NOT NULL,
      location TEXT NOT NULL DEFAULT 'Türkiye',
      data_sufficiency TEXT NOT NULL DEFAULT 'unavailable',
      sufficiency_note TEXT NOT NULL DEFAULT '',
      sources_queried TEXT NOT NULL DEFAULT '[]',
      top_demanded_skills TEXT NOT NULL DEFAULT '[]',
      official_board_links TEXT NOT NULL DEFAULT '[]',
      result_json TEXT NOT NULL,
      fetched_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (version_id) REFERENCES cv_versions(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS job_listings (
      id TEXT PRIMARY KEY,
      research_run_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      company TEXT,
      city TEXT,
      work_mode TEXT,
      required_experience TEXT,
      required_skills TEXT NOT NULL DEFAULT '[]',
      education_requirement TEXT,
      certificate_expectations TEXT NOT NULL DEFAULT '[]',
      posted_at TEXT,
      days_ago INTEGER,
      is_recent INTEGER NOT NULL DEFAULT 0,
      source TEXT NOT NULL,
      url TEXT,
      FOREIGN KEY (research_run_id) REFERENCES market_research_runs(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS skill_comparisons (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      version_id TEXT NOT NULL,
      research_run_id TEXT NOT NULL,
      match_score REAL NOT NULL,
      result_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (version_id) REFERENCES cv_versions(id) ON DELETE CASCADE,
      FOREIGN KEY (research_run_id) REFERENCES market_research_runs(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS career_roadmaps (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      version_id TEXT,
      analysis_id TEXT,
      target_role TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      short_term TEXT NOT NULL DEFAULT '[]',
      mid_term TEXT NOT NULL DEFAULT '[]',
      long_term TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (version_id) REFERENCES cv_versions(id) ON DELETE SET NULL,
      FOREIGN KEY (analysis_id) REFERENCES cv_analyses(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS pdf_reports (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      version_id TEXT,
      analysis_id TEXT,
      research_run_id TEXT,
      title TEXT NOT NULL,
      storage_path TEXT NOT NULL,
      file_size_bytes INTEGER NOT NULL DEFAULT 0,
      page_count INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (version_id) REFERENCES cv_versions(id) ON DELETE SET NULL,
      FOREIGN KEY (analysis_id) REFERENCES cv_analyses(id) ON DELETE SET NULL,
      FOREIGN KEY (research_run_id) REFERENCES market_research_runs(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS kvkk_consents (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      consent_type TEXT NOT NULL CHECK (consent_type IN ('data_processing', 'ai_transfer', 'market_matching')),
      granted INTEGER NOT NULL DEFAULT 0,
      version TEXT NOT NULL DEFAULT '1.0',
      ip_address TEXT,
      granted_at TEXT,
      revoked_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      action TEXT NOT NULL,
      resource_type TEXT NOT NULL,
      resource_id TEXT,
      metadata TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS career_goals (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      roadmap_id TEXT,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'skill',
      status TEXT NOT NULL DEFAULT 'planned',
      priority TEXT NOT NULL DEFAULT 'medium',
      progress_percent INTEGER NOT NULL DEFAULT 0,
      target_date TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (roadmap_id) REFERENCES career_roadmaps(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_cv_documents_user ON cv_documents(user_id);
    CREATE INDEX IF NOT EXISTS idx_cv_versions_user ON cv_versions(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_cv_analyses_user ON cv_analyses(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_market_runs_user ON market_research_runs(user_id, fetched_at DESC);
    CREATE INDEX IF NOT EXISTS idx_job_listings_run ON job_listings(research_run_id);
    CREATE INDEX IF NOT EXISTS idx_comparisons_user ON skill_comparisons(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_roadmaps_user ON career_roadmaps(user_id, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_reports_user ON pdf_reports(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_consents_user ON kvkk_consents(user_id, consent_type, granted_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_goals_user ON career_goals(user_id);
  `);
}

function seedLocalAccounts(db: SqliteDatabase): void {
  if (process.env.LOCAL_SEED_DEMO === "false") return;
  const now = new Date().toISOString();

  const accounts = [
    {
      id: "00000000-0000-4000-8000-000000000001",
      email: "demo@cvintelligence.local",
      password: process.env.LOCAL_DEMO_PASSWORD || "Demo1234!",
      full_name: "Demo Kullanıcı (Yerel Test)",
      role: "user",
    },
    {
      id: "00000000-0000-4000-8000-000000000002",
      email: "admin@cvintelligence.local",
      password: process.env.LOCAL_ADMIN_PASSWORD || "Admin1234!",
      full_name: "Sistem Yöneticisi (Yerel Test)",
      role: "admin",
    },
  ];

  const checkUser = db.prepare("SELECT id FROM users WHERE email = ?");
  const insertUser = db.prepare(`
    INSERT INTO users (
      id, email, password_hash, full_name, role, profession, target_role,
      kvkk_ai_consent, kvkk_consent_at, is_local_seed, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?, ?)
  `);
  const insertConsent = db.prepare(`
    INSERT INTO kvkk_consents (id, user_id, consent_type, granted, version, ip_address, granted_at, revoked_at)
    VALUES (?, ?, ?, 1, '1.0', '127.0.0.1', ?, NULL)
  `);

  for (const acc of accounts) {
    const exists = checkUser.get(acc.email);
    if (!exists) {
      insertUser.run(
        acc.id,
        acc.email,
        hashPasswordSyncForSeed(acc.password),
        acc.full_name,
        acc.role,
        null,
        null,
        now,
        now,
        now
      );
      for (const consentType of ["data_processing", "ai_transfer", "market_matching"]) {
        insertConsent.run(crypto.randomUUID(), acc.id, consentType, now);
      }
    }
  }
}

export function getDb(): SqliteDatabase {
  if (!globalForDb.__cviSqlite) {
    const db = openSqlite();
    initSchema(db);
    globalForDb.__cviSqlite = db;
  }
  if (!globalForDb.__cviSeeded && getDataMode() === "local") {
    seedLocalAccounts(globalForDb.__cviSqlite);
    globalForDb.__cviSeeded = true;
  }
  return globalForDb.__cviSqlite;
}

export function isLocalDemoSeedEnabled(): boolean {
  return getDataMode() === "local" && process.env.LOCAL_SEED_DEMO !== "false";
}
