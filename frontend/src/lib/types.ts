// =============================================================================
// CV INTELLIGENCE — Unified TypeScript Types (matches backend/schemas.py)
// =============================================================================

export interface EducationItem {
  institution?: string | null;
  degree?: string | null;
  field_of_study?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  raw_text: string;
}

export interface WorkExperienceItem {
  title?: string | null;
  company?: string | null;
  location?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  duration_months?: number | null;
  is_current: boolean;
  highlights: string[];
  raw_text: string;
}

export interface WorkDurationEntry {
  role?: string | null;
  company?: string | null;
  period: string;
  months: number;
  years: number;
}

export interface WorkDurationsSummary {
  total_years: number;
  total_months: number;
  entries: WorkDurationEntry[];
}

export interface LanguageItem {
  language: string;
  level?: string | null;
}

export interface ProjectItem {
  name: string;
  description: string;
  technologies: string[];
  url?: string | null;
}

export interface ExtractedCVProfile {
  // 13 required domain fields
  full_name: string | null;
  profession: string | null;
  specialization: string | null;
  education: EducationItem[];
  work_experience: WorkExperienceItem[];
  work_durations: WorkDurationsSummary;
  technical_skills: string[];
  software_tools: string[];
  certificates: string[];
  languages: LanguageItem[];
  projects: ProjectItem[];
  management_skills: string[];
  soft_skills: string[];

  // Metadata & contact
  extraction_method: "text" | "ocr" | "hybrid";
  ocr_used: boolean;
  ocr_available: boolean;
  ocr_note: string | null;
  page_count: number;
  char_count: number;
  field_confidence: Record<string, number>;
  missing_fields: string[];
  uncertain_fields: string[];
  raw_text: string;
  raw_text_preview: string;
  contact_email: string | null;
  contact_phone: string | null;
  location: string | null;
}

// ---------------------------------------------------------------------------
// 2. CV Analysis Models (Categories A–F)
// ---------------------------------------------------------------------------

export interface CompetencyDimension {
  score: number;
  assessment: string;
  evidence: string[];
}

export interface ProfessionalCompetency {
  mesleki_yeterlilik: CompetencyDimension;
  teknik_bilgi: CompetencyDimension;
  deneyim_seviyesi: CompetencyDimension;
  uzmanlik_derinligi: CompetencyDimension;
  sektorel_bilgi: CompetencyDimension;
  proje_deneyimi: CompetencyDimension;
}

export type QualityStatus = "Güçlü" | "Orta" | "Geliştirilmeli" | "Eksik";

export interface QualityDimension {
  score: number;
  status: QualityStatus;
  note: string;
  evidence: string[];
}

export interface CVQualityEvaluation {
  duzen: QualityDimension;
  icerik_butunlugu: QualityDimension;
  dil_ve_anlatim: QualityDimension;
  ats_uyumlulugu: QualityDimension;
  anahtar_kelime_kullanimi: QualityDimension;
  olculebilir_basari_ifadeleri: QualityDimension;
  eksik_bolumler: QualityDimension;
}

export interface CareerPotential {
  mevcut_pozisyona_uygunluk: string;
  alternatif_meslekler: string[];
  ust_pozisyonlar: string[];
  uzmanlasma_alanlari: string[];
  yonetici_potansiyeli: string;
  uzaktan_calisma_firsatlari: string;
}

export type ImpactLevel = "Yüksek" | "Orta" | "Düşük";

export interface EvidenceItem {
  title: string;
  detail: string;
  impact: ImpactLevel;
  evidence: string[];
}

export interface ImprovementItem {
  title: string;
  detail: string;
  priority: ImpactLevel;
  evidence: string[];
}

export interface RiskItem {
  category: string;
  level: ImpactLevel;
  description: string;
  evidence: string[];
  mitigation: string;
}

export interface OverallScores {
  career_fit: number;
  cv_quality: number;
  technical_competency: number;
  market_competitiveness: number;
  growth_potential: number;
}

export type ExperienceLevel =
  | "Junior"
  | "Mid"
  | "Senior"
  | "Lead"
  | "Yönetici"
  | "Belirsiz";

export interface CVAnalysisResult {
  professional_competency: ProfessionalCompetency;
  cv_quality: CVQualityEvaluation;
  career_potential: CareerPotential;
  strengths: EvidenceItem[];
  improvements: ImprovementItem[];
  risk_analysis: RiskItem[];
  ats_score: number;
  experience_level: ExperienceLevel;
  overall_scores: OverallScores;
  executive_summary: string;
  analysis_mode: "llm" | "local_nlp_rubric";
  model_used: string;
  analyzed_at: string;
  evidence_warnings: string[];
}

// ---------------------------------------------------------------------------
// 3. Market Research Models
// ---------------------------------------------------------------------------

export interface SourceQueryStatus {
  name: string;
  status: "ok" | "empty" | "error" | "skipped";
  count: number;
  url: string | null;
  note: string;
}

export type WorkMode = "Uzaktan" | "Hibrit" | "Ofis" | "Belirtilmemiş";

export interface JobListingItem {
  id: string;
  title: string;
  company: string;
  city: string;
  work_mode: WorkMode;
  required_experience: string | null;
  required_skills: string[];
  education_requirement: string | null;
  certificate_expectations: string[];
  posted_at: string | null;
  days_ago: number | null;
  is_recent: boolean;
  source: string;
  url: string;
}

export interface DemandedSkillStat {
  skill: string;
  frequency_count: number;
  frequency_pct: number;
}

export interface DistributionPoint {
  name: string;
  value: number;
}

export interface OfficialBoardLink {
  name: string;
  url: string;
  region: string;
  note: string;
}

export type DataSufficiency = "sufficient" | "limited" | "unavailable";

export interface MarketResearchResult {
  query: string;
  location: string;
  fetched_at: string;
  sources_queried: SourceQueryStatus[];
  data_sufficiency: DataSufficiency;
  sufficiency_note: string;
  listings: JobListingItem[];
  top_demanded_skills: DemandedSkillStat[];
  demand_distribution: DistributionPoint[];
  work_mode_distribution: DistributionPoint[];
  official_board_links: OfficialBoardLink[];
}

// ---------------------------------------------------------------------------
// 4. Skill Comparison Models
// ---------------------------------------------------------------------------

export interface MissingSkillItem {
  skill: string;
  priority: ImpactLevel;
  frequency_pct: number;
  demand_count: number;
}

export interface SkillComparisonResult {
  existing_skills: string[];
  market_demanded_skills: string[];
  missing_skills: MissingSkillItem[];
  advantage_skills: string[];
  priority_learning_topics: string[];
  match_score: number;
  evidence_map: Record<string, string>;
  comparison_note: string;
}

// ---------------------------------------------------------------------------
// 5. Career Roadmap Models
// ---------------------------------------------------------------------------

export interface LearningResource {
  name: string;
  url: string;
  type: string;
}

export interface RoadmapItem {
  id: string;
  title: string;
  category: string;
  why_needed: string;
  expected_benefit: string;
  priority: ImpactLevel;
  estimated_duration: string;
  learning_resources: LearningResource[];
  completed: boolean;
}

export interface CareerRoadmapResult {
  target_role: string;
  summary: string;
  short_term: RoadmapItem[];
  mid_term: RoadmapItem[];
  long_term: RoadmapItem[];
  generated_at: string;
}

// ---------------------------------------------------------------------------
// 6. Auth, KVKK & Persisted Entity DTOs
// ---------------------------------------------------------------------------

export type UserRole = "user" | "admin";
export type DataMode = "local" | "supabase";
export type ConsentType = "data_processing" | "ai_transfer" | "market_matching";

export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  profession: string | null;
  target_role: string | null;
  kvkk_ai_consent: boolean;
  kvkk_consent_at: string | null;
  created_at: string;
}

export interface ConsentRecord {
  id: string;
  user_id: string;
  consent_type: ConsentType;
  granted: boolean;
  version: string;
  granted_at: string | null;
  revoked_at: string | null;
}

export interface CVVersionSummary {
  id: string;
  document_id: string;
  document_title: string;
  version_number: number;
  file_name: string;
  file_size_bytes: number;
  mime_type: string;
  extraction_method: string;
  ocr_used: boolean;
  page_count: number;
  user_confirmed: boolean;
  confirmed_at: string | null;
  created_at: string;
  profile_summary?: {
    full_name: string | null;
    profession: string | null;
    specialization: string | null;
    skill_count: number;
    missing_count: number;
  };
}

export interface CVVersionDetail extends CVVersionSummary {
  raw_text: string;
  parsed_profile: ExtractedCVProfile;
}

export interface StoredAnalysis {
  id: string;
  user_id: string;
  version_id: string;
  cv_file_name?: string;
  version_number?: number;
  analysis_mode: "llm" | "local_nlp_rubric";
  model_used: string;
  career_fit_score: number;
  cv_quality_score: number;
  technical_score: number;
  market_competitiveness_score: number;
  growth_potential_score: number;
  ats_score: number;
  experience_level: string;
  result: CVAnalysisResult;
  created_at: string;
}

export interface StoredMarketResearch {
  id: string;
  user_id: string;
  version_id: string | null;
  query: string;
  location: string;
  data_sufficiency: DataSufficiency;
  sufficiency_note: string;
  result: MarketResearchResult;
  fetched_at: string;
}

export interface StoredComparison {
  id: string;
  user_id: string;
  version_id: string;
  research_run_id: string;
  cv_file_name?: string;
  research_query?: string;
  match_score: number;
  result: SkillComparisonResult;
  created_at: string;
}

export interface StoredRoadmap {
  id: string;
  user_id: string;
  version_id: string | null;
  analysis_id: string | null;
  target_role: string;
  result: CareerRoadmapResult;
  created_at: string;
  updated_at: string;
}

export interface StoredReport {
  id: string;
  user_id: string;
  version_id: string | null;
  analysis_id: string | null;
  research_run_id: string | null;
  cv_file_name?: string;
  version_number?: number;
  title: string;
  file_size_bytes: number;
  page_count: number;
  created_at: string;
}

export interface CareerGoalRecord {
  id: string;
  user_id: string;
  title: string;
  category: string;
  status: string;
  priority: string;
  progress_percent: number;
  target_date: string | null;
  notes: string | null;
  updated_at: string;
}

export interface AuditLogRecord {
  id: string;
  user_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface DashboardPayload {
  kpis: {
    total_analyses: number;
    last_analysis_date: string | null;
    career_fit_score: number | null;
    cv_quality_score: number | null;
    technical_competency_score: number | null;
    market_competitiveness_score: number | null;
    growth_potential_score: number | null;
    last_research_date: string | null;
  };
  charts: {
    career_performance: Array<{ metric: string; skor: number; hedef: number }>;
    competency_radar: Array<{ subject: string; skor: number; tam: number }>;
    cv_vs_market: Array<{ skill: string; cv: number; piyasa: number }>;
    strengths_weaknesses: Array<{ name: string; skor: number; tip: "Güçlü" | "Geliştirilmeli" }>;
    market_demand_distribution: Array<{ name: string; value: number }>;
    career_progression: Array<{
      date: string;
      label: string;
      uyum: number;
      kalite: number;
      teknik: number;
      ats: number;
    }>;
  };
  has_cv: boolean;
  has_analysis: boolean;
  has_market_research: boolean;
  has_comparison: boolean;
  latest_analysis_mode: string | null;
  latest_experience_level: string | null;
  latest_ats_score: number | null;
  active_cv: CVVersionSummary | null;
  recent_activities: AuditLogRecord[];
}
