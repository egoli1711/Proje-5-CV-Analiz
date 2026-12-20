from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Literal

from pydantic import BaseModel, Field


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# ---------------------------------------------------------------------------
# 1. CV Extraction Models (13 Required Fields + Metadata)
# ---------------------------------------------------------------------------


class EducationItem(BaseModel):
    institution: str | None = None
    degree: str | None = None
    field_of_study: str | None = None
    start_date: str | None = None
    end_date: str | None = None
    raw_text: str = ""


class WorkExperienceItem(BaseModel):
    title: str | None = None
    company: str | None = None
    location: str | None = None
    start_date: str | None = None
    end_date: str | None = None
    duration_months: int | None = None
    is_current: bool = False
    highlights: list[str] = Field(default_factory=list)
    raw_text: str = ""


class WorkDurationEntry(BaseModel):
    role: str | None = None
    company: str | None = None
    period: str
    months: int
    years: float


class WorkDurationsSummary(BaseModel):
    total_years: float = 0.0
    total_months: int = 0
    entries: list[WorkDurationEntry] = Field(default_factory=list)


class LanguageItem(BaseModel):
    language: str
    level: str | None = None


class ProjectItem(BaseModel):
    name: str
    description: str = ""
    technologies: list[str] = Field(default_factory=list)
    url: str | None = None


class ExtractedCVProfile(BaseModel):
    # 13 required domain fields
    full_name: str | None = None
    profession: str | None = None
    specialization: str | None = None
    education: list[EducationItem] = Field(default_factory=list)
    work_experience: list[WorkExperienceItem] = Field(default_factory=list)
    work_durations: WorkDurationsSummary = Field(default_factory=WorkDurationsSummary)
    technical_skills: list[str] = Field(default_factory=list)
    software_tools: list[str] = Field(default_factory=list)
    certificates: list[str] = Field(default_factory=list)
    languages: list[LanguageItem] = Field(default_factory=list)
    projects: list[ProjectItem] = Field(default_factory=list)
    management_skills: list[str] = Field(default_factory=list)
    soft_skills: list[str] = Field(default_factory=list)

    # Extraction metadata & contact
    extraction_method: Literal["text", "ocr", "hybrid"] = "text"
    ocr_used: bool = False
    ocr_available: bool = False
    ocr_note: str | None = None
    page_count: int = 0
    char_count: int = 0
    field_confidence: dict[str, float] = Field(default_factory=dict)
    missing_fields: list[str] = Field(default_factory=list)
    uncertain_fields: list[str] = Field(default_factory=list)
    raw_text: str = ""
    raw_text_preview: str = ""
    contact_email: str | None = None
    contact_phone: str | None = None
    location: str | None = None


# ---------------------------------------------------------------------------
# 2. CV Analysis Models (Categories A–F)
# ---------------------------------------------------------------------------


class CompetencyDimension(BaseModel):
    score: int = Field(ge=0, le=100)
    assessment: str
    evidence: list[str] = Field(default_factory=list)


class ProfessionalCompetency(BaseModel):
    mesleki_yeterlilik: CompetencyDimension
    teknik_bilgi: CompetencyDimension
    deneyim_seviyesi: CompetencyDimension
    uzmanlik_derinligi: CompetencyDimension
    sektorel_bilgi: CompetencyDimension
    proje_deneyimi: CompetencyDimension


class QualityDimension(BaseModel):
    score: int = Field(ge=0, le=100)
    status: Literal["Güçlü", "Orta", "Geliştirilmeli", "Eksik"]
    note: str
    evidence: list[str] = Field(default_factory=list)


class CVQualityEvaluation(BaseModel):
    duzen: QualityDimension
    icerik_butunlugu: QualityDimension
    dil_ve_anlatim: QualityDimension
    ats_uyumlulugu: QualityDimension
    anahtar_kelime_kullanimi: QualityDimension
    olculebilir_basari_ifadeleri: QualityDimension
    eksik_bolumler: QualityDimension


class CareerPotential(BaseModel):
    mevcut_pozisyona_uygunluk: str
    alternatif_meslekler: list[str] = Field(default_factory=list)
    ust_pozisyonlar: list[str] = Field(default_factory=list)
    uzmanlasma_alanlari: list[str] = Field(default_factory=list)
    yonetici_potansiyeli: str
    uzaktan_calisma_firsatlari: str


class EvidenceItem(BaseModel):
    title: str
    detail: str
    impact: Literal["Yüksek", "Orta", "Düşük"] = "Orta"
    evidence: list[str] = Field(default_factory=list)


class ImprovementItem(BaseModel):
    title: str
    detail: str
    priority: Literal["Yüksek", "Orta", "Düşük"] = "Orta"
    evidence: list[str] = Field(default_factory=list)


class RiskItem(BaseModel):
    category: str
    level: Literal["Yüksek", "Orta", "Düşük"]
    description: str
    evidence: list[str] = Field(default_factory=list)
    mitigation: str


class OverallScores(BaseModel):
    career_fit: int = Field(ge=0, le=100)
    cv_quality: int = Field(ge=0, le=100)
    technical_competency: int = Field(ge=0, le=100)
    market_competitiveness: int = Field(ge=0, le=100)
    growth_potential: int = Field(ge=0, le=100)


class CVAnalysisRequest(BaseModel):
    profile: ExtractedCVProfile
    target_role: str | None = None
    market_skills: list[str] = Field(default_factory=list)


class CVAnalysisResult(BaseModel):
    professional_competency: ProfessionalCompetency
    cv_quality: CVQualityEvaluation
    career_potential: CareerPotential
    strengths: list[EvidenceItem] = Field(default_factory=list)
    improvements: list[ImprovementItem] = Field(default_factory=list)
    risk_analysis: list[RiskItem] = Field(default_factory=list)
    ats_score: int = Field(ge=0, le=100)
    experience_level: Literal["Junior", "Mid", "Senior", "Lead", "Yönetici", "Belirsiz"] = "Belirsiz"
    overall_scores: OverallScores
    executive_summary: str
    analysis_mode: Literal["llm", "local_nlp_rubric"] = "local_nlp_rubric"
    model_used: str = "local-turkish-rubric-v1"
    analyzed_at: str = Field(default_factory=utc_now_iso)
    evidence_warnings: list[str] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# 3. Market Research Models
# ---------------------------------------------------------------------------


class SourceQueryStatus(BaseModel):
    name: str
    status: Literal["ok", "empty", "error", "skipped"]
    count: int = 0
    url: str | None = None
    note: str = ""


class JobListingItem(BaseModel):
    id: str
    title: str
    company: str
    city: str = "Belirtilmemiş"
    work_mode: Literal["Uzaktan", "Hibrit", "Ofis", "Belirtilmemiş"] = "Belirtilmemiş"
    required_experience: str | None = None
    required_skills: list[str] = Field(default_factory=list)
    education_requirement: str | None = None
    certificate_expectations: list[str] = Field(default_factory=list)
    posted_at: str | None = None
    days_ago: int | None = None
    is_recent: bool = False
    source: str
    url: str


class DemandedSkillStat(BaseModel):
    skill: str
    frequency_count: int
    frequency_pct: float


class DistributionPoint(BaseModel):
    name: str
    value: int


class OfficialBoardLink(BaseModel):
    name: str
    url: str
    region: str = "Global"
    note: str = ""


class MarketResearchRequest(BaseModel):
    query: str
    location: str = "Türkiye"
    skills: list[str] = Field(default_factory=list)
    max_listings: int = Field(default=25, ge=1, le=60)


class MarketResearchResult(BaseModel):
    query: str
    location: str
    fetched_at: str = Field(default_factory=utc_now_iso)
    sources_queried: list[SourceQueryStatus] = Field(default_factory=list)
    data_sufficiency: Literal["sufficient", "limited", "unavailable"] = "unavailable"
    sufficiency_note: str = ""
    listings: list[JobListingItem] = Field(default_factory=list)
    top_demanded_skills: list[DemandedSkillStat] = Field(default_factory=list)
    demand_distribution: list[DistributionPoint] = Field(default_factory=list)
    work_mode_distribution: list[DistributionPoint] = Field(default_factory=list)
    official_board_links: list[OfficialBoardLink] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# 4. Skill Comparison Models
# ---------------------------------------------------------------------------


class MissingSkillItem(BaseModel):
    skill: str
    priority: Literal["Yüksek", "Orta", "Düşük"]
    frequency_pct: float
    demand_count: int


class SkillComparisonRequest(BaseModel):
    profile: ExtractedCVProfile
    market_research: MarketResearchResult


class SkillComparisonResult(BaseModel):
    existing_skills: list[str] = Field(default_factory=list)
    market_demanded_skills: list[str] = Field(default_factory=list)
    missing_skills: list[MissingSkillItem] = Field(default_factory=list)
    advantage_skills: list[str] = Field(default_factory=list)
    priority_learning_topics: list[str] = Field(default_factory=list)
    match_score: int = Field(ge=0, le=100)
    evidence_map: dict[str, str] = Field(default_factory=dict)
    comparison_note: str = ""


# ---------------------------------------------------------------------------
# 5. Career Roadmap Models
# ---------------------------------------------------------------------------


class LearningResource(BaseModel):
    name: str
    url: str
    type: str = "Kurs"


class RoadmapItem(BaseModel):
    id: str
    title: str
    category: str
    why_needed: str
    expected_benefit: str
    priority: Literal["Yüksek", "Orta", "Düşük"]
    estimated_duration: str
    learning_resources: list[LearningResource] = Field(default_factory=list)
    completed: bool = False


class CareerRoadmapRequest(BaseModel):
    profile: ExtractedCVProfile
    analysis: CVAnalysisResult
    comparison: SkillComparisonResult | None = None
    target_role: str | None = None


class CareerRoadmapResult(BaseModel):
    target_role: str
    summary: str
    short_term: list[RoadmapItem] = Field(default_factory=list)
    mid_term: list[RoadmapItem] = Field(default_factory=list)
    long_term: list[RoadmapItem] = Field(default_factory=list)
    generated_at: str = Field(default_factory=utc_now_iso)


# ---------------------------------------------------------------------------
# 6. Report & Full Pipeline Models
# ---------------------------------------------------------------------------


class ReportRequest(BaseModel):
    profile: ExtractedCVProfile
    analysis: CVAnalysisResult
    market_research: MarketResearchResult | None = None
    comparison: SkillComparisonResult | None = None
    roadmap: CareerRoadmapResult | None = None
    report_title: str | None = None
    generated_at: str = Field(default_factory=utc_now_iso)


class FullPipelineResponse(BaseModel):
    profile: ExtractedCVProfile
    analysis: CVAnalysisResult
    market_research: MarketResearchResult
    comparison: SkillComparisonResult
    roadmap: CareerRoadmapResult
    meta: dict[str, Any] = Field(default_factory=dict)
