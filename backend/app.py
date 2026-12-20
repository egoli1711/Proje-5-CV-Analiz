from __future__ import annotations

import os
import sys
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

# Ensure backend directory is importable regardless of cwd
BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

# Load .env from project root (and backend/.env if present)
load_dotenv(PROJECT_ROOT / ".env")
load_dotenv(BACKEND_DIR / ".env", override=False)

from schemas import (  # noqa: E402
    CareerRoadmapRequest,
    CareerRoadmapResult,
    CVAnalysisRequest,
    CVAnalysisResult,
    ExtractedCVProfile,
    FullPipelineResponse,
    MarketResearchRequest,
    MarketResearchResult,
    ReportRequest,
    SkillComparisonRequest,
    SkillComparisonResult,
    utc_now_iso,
)
from services.ai_analyzer import analyze_cv_profile  # noqa: E402
from services.comparison_engine import compare_cv_with_market  # noqa: E402
from services.cv_parser import parse_cv_text  # noqa: E402
from services.market_research import conduct_market_research  # noqa: E402
from services.pdf_extractor import PDFValidationError, extract_text_from_pdf  # noqa: E402
from services.pdf_report import generate_corporate_pdf_report  # noqa: E402
from services.roadmap_engine import generate_career_roadmap  # noqa: E402


def _parse_allowed_origins() -> list[str]:
    raw = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
    origins = [o.strip() for o in raw.split(",") if o.strip()]
    return origins or ["http://localhost:3000"]


def _check_ocr_available() -> bool:
    try:
        import rapidocr_onnxruntime  # noqa: F401

        return True
    except Exception:
        return False


def _configured_llm_provider() -> str | None:
    if os.getenv("OPENAI_API_KEY"):
        return "openai"
    if os.getenv("GEMINI_API_KEY"):
        return "gemini"
    if os.getenv("ANTHROPIC_API_KEY"):
        return "anthropic"
    return None


app = FastAPI(
    title="CV INTELLIGENCE API",
    description="Türkçe CV ayrıştırma, kanıta dayalı kariyer analizi, canlı iş piyasası araştırması ve kurumsal A4 PDF rapor servisi.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_parse_allowed_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(PDFValidationError)
async def pdf_validation_handler(_request, exc: PDFValidationError):
    return JSONResponse(status_code=400, content={"detail": str(exc)})


@app.get("/health")
def health_check():
    provider = _configured_llm_provider()
    return {
        "status": "ok",
        "service": "cv-intelligence-backend",
        "version": "1.0.0",
        "timestamp": utc_now_iso(),
        "ocr_available": _check_ocr_available(),
        "llm_provider": provider,
        "analysis_mode_default": "llm" if provider else "local_nlp_rubric",
    }


@app.post("/api/v1/extract-pdf", response_model=ExtractedCVProfile)
async def extract_pdf_endpoint(file: UploadFile = File(...)):
    filename = (file.filename or "").lower()
    if filename and not filename.endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Yalnızca .pdf uzantılı dosyalar kabul edilmektedir.",
        )
    data = await file.read()
    try:
        extraction = extract_text_from_pdf(data)
    except PDFValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return parse_cv_text(extraction)


@app.post("/api/v1/analyze-cv", response_model=CVAnalysisResult)
def analyze_cv_endpoint(payload: CVAnalysisRequest):
    return analyze_cv_profile(
        profile=payload.profile,
        target_role=payload.target_role,
        market_skills=payload.market_skills,
    )


@app.post("/api/v1/market-research", response_model=MarketResearchResult)
def market_research_endpoint(payload: MarketResearchRequest):
    return conduct_market_research(
        query=payload.query,
        location=payload.location,
        skills=payload.skills,
        max_listings=payload.max_listings,
    )


@app.post("/api/v1/compare-skills", response_model=SkillComparisonResult)
def compare_skills_endpoint(payload: SkillComparisonRequest):
    return compare_cv_with_market(
        profile=payload.profile,
        market=payload.market_research,
    )


@app.post("/api/v1/career-roadmap", response_model=CareerRoadmapResult)
def career_roadmap_endpoint(payload: CareerRoadmapRequest):
    return generate_career_roadmap(
        profile=payload.profile,
        analysis=payload.analysis,
        comparison=payload.comparison,
        target_role=payload.target_role,
    )


@app.post("/api/v1/generate-report")
def generate_report_endpoint(payload: ReportRequest):
    try:
        pdf_bytes = generate_corporate_pdf_report(payload)
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"PDF rapor oluşturulurken hata meydana geldi: {exc}",
        ) from exc

    safe_name = "cv-intelligence-rapor.pdf"
    if payload.profile.full_name:
        from services.taxonomy import fold_tr

        folded_name = fold_tr(payload.profile.full_name)
        slug = "".join(c if (c.isascii() and (c.isalnum() or c in "-_")) else "-" for c in folded_name)
        slug = "-".join(part for part in slug.split("-") if part)[:40]
        if slug:
            safe_name = f"cv-rapor-{slug}.pdf"

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}"'},
    )


@app.post("/api/v1/full-pipeline", response_model=FullPipelineResponse)
async def full_pipeline_endpoint(
    file: UploadFile = File(...),
    target_role: str | None = Form(default=None),
    location: str = Form(default="Türkiye"),
):
    data = await file.read()
    try:
        extraction = extract_text_from_pdf(data)
    except PDFValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    profile = parse_cv_text(extraction)
    query = (target_role or profile.profession or "Yazılım Geliştirici").strip()

    market = conduct_market_research(
        query=query,
        location=location,
        skills=profile.technical_skills + profile.software_tools,
        max_listings=25,
    )
    market_skills = [s.skill for s in market.top_demanded_skills]
    analysis = analyze_cv_profile(
        profile=profile,
        target_role=target_role or profile.profession,
        market_skills=market_skills,
    )
    comparison = compare_cv_with_market(profile=profile, market=market)
    roadmap = generate_career_roadmap(
        profile=profile,
        analysis=analysis,
        comparison=comparison,
        target_role=query,
    )

    return FullPipelineResponse(
        profile=profile,
        analysis=analysis,
        market_research=market,
        comparison=comparison,
        roadmap=roadmap,
        meta={
            "pipeline_version": "1.0.0",
            "executed_at": utc_now_iso(),
            "query_used": query,
            "location": location,
            "analysis_mode": analysis.analysis_mode,
            "data_sufficiency": market.data_sufficiency,
        },
    )
