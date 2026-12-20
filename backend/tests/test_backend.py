from __future__ import annotations

import io
import os
import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from pypdf import PdfReader
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import app  # noqa: E402
from schemas import (  # noqa: E402
    DemandedSkillStat,
    ExtractedCVProfile,
    JobListingItem,
    MarketResearchResult,
    ReportRequest,
)
from services.comparison_engine import compare_cv_with_market  # noqa: E402
from services.market_research import conduct_market_research  # noqa: E402
from services.pdf_extractor import MAX_PDF_BYTES  # noqa: E402


client = TestClient(app)


def _register_test_font() -> str:
    font_name = "TestArialTR"
    if font_name in pdfmetrics.getRegisteredFontNames():
        return font_name
    for path in (r"C:\Windows\Fonts\arial.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"):
        if os.path.exists(path):
            pdfmetrics.registerFont(TTFont(font_name, path))
            return font_name
    return "Helvetica"


def _make_sample_turkish_cv_pdf() -> bytes:
    """Create a real text-based Turkish CV PDF containing all 13 profile fields."""
    buf = io.BytesIO()
    font = _register_test_font()
    c = canvas.Canvas(buf, pagesize=A4)
    lines = [
        "Ayşe Yılmaz",
        "Kıdemli Veri Bilimci",
        "İstanbul, Türkiye | ayse.yilmaz@ornek.com | +90 532 123 45 67",
        "",
        "Özet",
        "Uzmanlık: Doğal Dil İşleme ve Üretken Yapay Zeka alanında 5 yıl deneyimli veri bilimci.",
        "Kurumsal şirketlerde makine öğrenmesi modellerini üretim ortamına taşıdım ve gelirleri %28 artırdım.",
        "",
        "İş Deneyimi",
        "Kıdemli Veri Bilimci - Anadolu Teknoloji A.Ş. | Oca 2022 - Halen",
        "- Müşteri kayıp tahmin modelini geliştirdim; kayıp oranını %18 azalttım ve yıllık 2.4 milyon TL tasarruf sağladım.",
        "- FastAPI ve Docker tabanlı REST API mikroservisini tasarladım ve ekip liderliği üstlendim.",
        "Veri Analisti - Boğaziçi Finans | Mar 2020 - Ara 2021",
        "- SQL ve Power BI ile otomatik raporlama kurdum; haftalık rapor süresini %65 kısalttım.",
        "",
        "Eğitim",
        "İstanbul Teknik Üniversitesi - Yüksek Lisans, Bilgisayar Mühendisliği | 2018 - 2020",
        "Orta Doğu Teknik Üniversitesi - Lisans, İstatistik | 2014 - 2018",
        "",
        "Teknik Beceriler",
        "Python, SQL, Machine Learning, Deep Learning, NLP, Pandas, NumPy, Scikit-learn, TensorFlow, FastAPI, Docker, AWS, Kubernetes",
        "",
        "Yazılım ve Araçlar",
        "PostgreSQL, Git, Power BI, Tableau, Jira, Excel, Redis",
        "",
        "Sertifikalar",
        "AWS Certified Machine Learning – Specialty",
        "DeepLearning.AI TensorFlow Developer Sertifikası",
        "",
        "Yabancı Diller",
        "Türkçe (Anadil), İngilizce (C1 İleri), Almanca (B1 Orta)",
        "",
        "Projeler",
        "Türkçe Duygu Analizi Platformu: Müşteri yorumlarını gerçek zamanlı sınıflandıran Python, NLP ve FastAPI projesi. https://github.com/ornek/tr-sentiment",
        "Talep Tahmin Motoru: E-ticaret verileriyle XGBoost ve PostgreSQL kullanarak %92 doğruluk elde edilen model.",
        "",
        "Yönetim Becerileri",
        "Proje Yönetimi, Ekip Yönetimi, Agile/Scrum, Paydaş Yönetimi, Mentorluk",
        "",
        "Kişisel Beceriler",
        "Analitik Düşünme, Problem Çözme, Etkili İletişim, Takım Çalışması, Liderlik",
    ]
    y = 800
    c.setFont(font, 10)
    for line in lines:
        c.drawString(40, y, line)
        y -= 17
        if y < 50:
            c.showPage()
            c.setFont(font, 10)
            y = 800
    c.save()
    buf.seek(0)
    return buf.read()


def test_health_endpoint():
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["service"] == "cv-intelligence-backend"
    assert "ocr_available" in data
    assert data["analysis_mode_default"] in {"llm", "local_nlp_rubric"}


def test_invalid_file_rejection():
    # Wrong extension
    resp_ext = client.post(
        "/api/v1/extract-pdf",
        files={"file": ("not_a_pdf.txt", b"hello world", "text/plain")},
    )
    assert resp_ext.status_code == 400

    # .pdf extension but invalid magic bytes
    resp_magic = client.post(
        "/api/v1/extract-pdf",
        files={"file": ("fake.pdf", b"NOT_A_REAL_PDF_CONTENT", "application/pdf")},
    )
    assert resp_magic.status_code == 400
    assert "PDF" in resp_magic.json()["detail"]

    # Oversize (> 10 MB)
    oversize = b"%PDF-1.4\n" + (b"0" * (MAX_PDF_BYTES + 10))
    resp_big = client.post(
        "/api/v1/extract-pdf",
        files={"file": ("huge.pdf", oversize, "application/pdf")},
    )
    assert resp_big.status_code == 400
    assert "10 MB" in resp_big.json()["detail"]


def test_extract_turkish_cv_all_13_fields():
    pdf_bytes = _make_sample_turkish_cv_pdf()
    resp = client.post(
        "/api/v1/extract-pdf",
        files={"file": ("ayse_yilmaz_cv.pdf", pdf_bytes, "application/pdf")},
    )
    assert resp.status_code == 200, resp.text
    p = resp.json()

    # Check all 13 required fields exist and are accurately extracted
    assert p["full_name"] == "Ayşe Yılmaz"
    assert p["profession"] is not None and "Veri Bilimci" in p["profession"]
    assert p["specialization"] is not None and "Doğal Dil" in p["specialization"]
    assert len(p["education"]) >= 2
    assert len(p["work_experience"]) >= 2
    assert p["work_durations"]["total_years"] >= 4.0
    assert "Python" in p["technical_skills"]
    assert "Machine Learning" in p["technical_skills"]
    assert "NLP" in p["technical_skills"]
    assert "PostgreSQL" in p["software_tools"]
    assert "Power BI" in p["software_tools"]
    assert len(p["certificates"]) >= 2
    assert any(lang["language"] == "İngilizce" for lang in p["languages"])
    assert len(p["projects"]) >= 2
    assert len(p["management_skills"]) >= 2
    assert len(p["soft_skills"]) >= 2
    assert p["contact_email"] == "ayse.yilmaz@ornek.com"
    assert p["location"] == "İstanbul"
    assert p["extraction_method"] == "text"
    assert p["ocr_used"] is False


def test_ai_analyzer_local_nlp_honesty_and_evidence(monkeypatch):
    # Ensure no LLM API keys are set so local_nlp_rubric is guaranteed
    for key in ("OPENAI_API_KEY", "GEMINI_API_KEY", "ANTHROPIC_API_KEY"):
        monkeypatch.delenv(key, raising=False)

    pdf_bytes = _make_sample_turkish_cv_pdf()
    profile = client.post(
        "/api/v1/extract-pdf",
        files={"file": ("cv.pdf", pdf_bytes, "application/pdf")},
    ).json()

    resp = client.post(
        "/api/v1/analyze-cv",
        json={"profile": profile, "target_role": "Kıdemli Veri Bilimci", "market_skills": ["Python", "SQL", "AWS", "MLOps"]},
    )
    assert resp.status_code == 200, resp.text
    analysis = resp.json()

    assert analysis["analysis_mode"] == "local_nlp_rubric"
    assert analysis["model_used"] == "local-turkish-rubric-v1"
    assert 0 <= analysis["ats_score"] <= 100
    assert analysis["experience_level"] in {"Junior", "Mid", "Senior", "Lead", "Yönetici", "Belirsiz"}
    # Categories A-F
    for key in (
        "professional_competency",
        "cv_quality",
        "career_potential",
        "strengths",
        "improvements",
        "risk_analysis",
        "overall_scores",
    ):
        assert key in analysis
    assert len(analysis["strengths"]) >= 1
    assert len(analysis["risk_analysis"]) >= 5
    # Verify real evidence snippets from the CV appear
    measurable_ev = analysis["cv_quality"]["olculebilir_basari_ifadeleri"]["evidence"]
    assert len(measurable_ev) >= 1
    assert any("%" in ev or "TL" in ev for ev in measurable_ev)


def test_market_research_strict_anti_fabrication():
    # Case 1: All public APIs raise network errors -> unavailable, 0 fake listings
    with patch("services.market_research.httpx.Client.get", side_effect=RuntimeError("Network down")):
        res_err = conduct_market_research(query="Veri Bilimci", location="Türkiye")
        assert res_err.data_sufficiency == "unavailable"
        assert res_err.listings == []
        assert len(res_err.top_demanded_skills) == 0
        assert len(res_err.official_board_links) == 8
        assert "sahte" in res_err.sufficiency_note.lower() or "sentetik" in res_err.sufficiency_note.lower()

    # Case 2: All public APIs return empty arrays -> unavailable, 0 fake listings
    empty_resp = MagicMock()
    empty_resp.status_code = 200
    empty_resp.json.return_value = {"jobs": [], "data": [], "results": []}
    with patch("services.market_research.httpx.Client.get", return_value=empty_resp):
        res_empty = conduct_market_research(query="Veri Bilimci", location="Türkiye")
        assert res_empty.data_sufficiency == "unavailable"
        assert res_empty.listings == []
        assert len(res_empty.sources_queried) >= 3


def test_skill_comparison_synonym_matching():
    profile = ExtractedCVProfile(
        full_name="Test Aday",
        profession="Data Scientist",
        technical_skills=["ml", "js", "Python"],
        software_tools=["postgres", "powerbi"],
        management_skills=[],
        soft_skills=[],
    )
    market = MarketResearchResult(
        query="Data Scientist",
        location="Türkiye",
        data_sufficiency="sufficient",
        sufficiency_note="Test verisi",
        listings=[
            JobListingItem(id="1", title="DS 1", company="Co", source="Remotive", url="https://example.com/1", required_skills=["Machine Learning", "PostgreSQL", "Kubernetes"]),
            JobListingItem(id="2", title="DS 2", company="Co", source="Remotive", url="https://example.com/2", required_skills=["Machine Learning", "JavaScript", "Power BI"]),
            JobListingItem(id="3", title="DS 3", company="Co", source="Remotive", url="https://example.com/3", required_skills=["Machine Learning", "Kubernetes", "Power BI"]),
        ],
        top_demanded_skills=[
            DemandedSkillStat(skill="Machine Learning", frequency_count=3, frequency_pct=100.0),
            DemandedSkillStat(skill="Power BI", frequency_count=2, frequency_pct=66.7),
            DemandedSkillStat(skill="Kubernetes", frequency_count=2, frequency_pct=66.7),
            DemandedSkillStat(skill="PostgreSQL", frequency_count=1, frequency_pct=33.3),
            DemandedSkillStat(skill="JavaScript", frequency_count=1, frequency_pct=33.3),
        ],
    )
    comp = compare_cv_with_market(profile, market)
    missing_names = {m.skill for m in comp.missing_skills}
    assert missing_names == {"Kubernetes"}
    assert "Python" in comp.advantage_skills
    assert comp.match_score > 70


def test_career_roadmap_mandatory_fields(monkeypatch):
    for key in ("OPENAI_API_KEY", "GEMINI_API_KEY", "ANTHROPIC_API_KEY"):
        monkeypatch.delenv(key, raising=False)

    pdf_bytes = _make_sample_turkish_cv_pdf()
    profile = client.post(
        "/api/v1/extract-pdf",
        files={"file": ("cv.pdf", pdf_bytes, "application/pdf")},
    ).json()
    analysis = client.post(
        "/api/v1/analyze-cv",
        json={"profile": profile, "target_role": "Kıdemli Veri Bilimci"},
    ).json()
    market = MarketResearchResult(
        query="Veri Bilimci",
        location="Türkiye",
        data_sufficiency="sufficient",
        sufficiency_note="Test",
        listings=[
            JobListingItem(id="1", title="Data Scientist", company="X", source="Remotive", url="https://example.com/a", required_skills=["Python", "Kubernetes", "Terraform"]),
            JobListingItem(id="2", title="Data Scientist", company="Y", source="Remotive", url="https://example.com/b", required_skills=["Python", "Kubernetes", "ML"]),
            JobListingItem(id="3", title="Data Scientist", company="Z", source="Remotive", url="https://example.com/c", required_skills=["Python", "Kubernetes", "Terraform"]),
        ],
        top_demanded_skills=[
            DemandedSkillStat(skill="Python", frequency_count=3, frequency_pct=100.0),
            DemandedSkillStat(skill="Kubernetes", frequency_count=3, frequency_pct=100.0),
            DemandedSkillStat(skill="Terraform", frequency_count=2, frequency_pct=66.7),
        ],
    )
    comparison = client.post(
        "/api/v1/compare-skills",
        json={"profile": profile, "market_research": market.model_dump()},
    ).json()

    resp = client.post(
        "/api/v1/career-roadmap",
        json={"profile": profile, "analysis": analysis, "comparison": comparison, "target_role": "Lead Data Scientist"},
    )
    assert resp.status_code == 200, resp.text
    roadmap = resp.json()
    for horizon in ("short_term", "mid_term", "long_term"):
        assert len(roadmap[horizon]) >= 1
        for item in roadmap[horizon]:
            assert item["why_needed"].strip()
            assert item["expected_benefit"].strip()
            assert item["priority"] in {"Yüksek", "Orta", "Düşük"}
            assert item["estimated_duration"].strip()
            assert len(item["learning_resources"]) >= 1
            assert item["completed"] is False


def test_corporate_a4_pdf_report_generation(monkeypatch):
    for key in ("OPENAI_API_KEY", "GEMINI_API_KEY", "ANTHROPIC_API_KEY"):
        monkeypatch.delenv(key, raising=False)

    pdf_bytes = _make_sample_turkish_cv_pdf()
    profile = client.post(
        "/api/v1/extract-pdf",
        files={"file": ("cv.pdf", pdf_bytes, "application/pdf")},
    ).json()
    analysis = client.post(
        "/api/v1/analyze-cv",
        json={"profile": profile, "target_role": "Kıdemli Veri Bilimci"},
    ).json()
    market = MarketResearchResult(
        query="Veri Bilimci",
        location="Türkiye",
        data_sufficiency="sufficient",
        sufficiency_note="Test amaçlı örnek canlı şema.",
        listings=[
            JobListingItem(id="1", title="Senior Data Scientist", company="Örnek Teknoloji", city="İstanbul", work_mode="Hibrit", source="Remotive", url="https://example.com/1", required_skills=["Python", "SQL", "AWS", "Terraform"], posted_at="2026-12-10", days_ago=9, is_recent=True),
            JobListingItem(id="2", title="ML Engineer", company="Analitik A.Ş.", city="Ankara", work_mode="Uzaktan", source="Arbeitnow", url="https://example.com/2", required_skills=["Python", "Docker", "Kubernetes", "Terraform"], posted_at="2026-12-08", days_ago=11, is_recent=True),
            JobListingItem(id="3", title="Data Scientist", company="Bulut Bilişim", city="İzmir", work_mode="Uzaktan", source="The Muse", url="https://example.com/3", required_skills=["Python", "AWS", "Apache Spark"], posted_at="2026-12-05", days_ago=14, is_recent=True),
        ],
        top_demanded_skills=[
            DemandedSkillStat(skill="Python", frequency_count=3, frequency_pct=100.0),
            DemandedSkillStat(skill="AWS", frequency_count=2, frequency_pct=66.7),
            DemandedSkillStat(skill="Terraform", frequency_count=2, frequency_pct=66.7),
            DemandedSkillStat(skill="Apache Spark", frequency_count=1, frequency_pct=33.3),
        ],
    )
    comparison = client.post(
        "/api/v1/compare-skills",
        json={"profile": profile, "market_research": market.model_dump()},
    ).json()
    roadmap = client.post(
        "/api/v1/career-roadmap",
        json={"profile": profile, "analysis": analysis, "comparison": comparison, "target_role": "Kıdemli Veri Bilimci"},
    ).json()

    resp = client.post(
        "/api/v1/generate-report",
        json={
            "profile": profile,
            "analysis": analysis,
            "market_research": market.model_dump(),
            "comparison": comparison,
            "roadmap": roadmap,
            "report_title": "Kapsamlı Türkçe Rapor – çğıİöşü ÇĞİÖŞÜ",
        },
    )
    assert resp.status_code == 200, resp.text
    assert resp.headers["content-type"].startswith("application/pdf")
    out_bytes = resp.content
    assert out_bytes.startswith(b"%PDF-")

    reader = PdfReader(io.BytesIO(out_bytes))
    assert len(reader.pages) >= 5

    # Verify A4 page dimensions (595.28 x 841.89 pt approx)
    box = reader.pages[0].mediabox
    assert abs(float(box.width) - 595.28) < 2.0
    assert abs(float(box.height) - 841.89) < 2.0

    # Verify Turkish characters are preserved crisply on re-extraction
    extracted = "\n".join((pg.extract_text() or "") for pg in reader.pages)
    for tr_char in ("ç", "ğ", "ı", "İ", "ö", "ş", "ü", "Ç", "Ğ", "Ö", "Ş", "Ü"):
        assert tr_char in extracted, f"Missing Turkish character in PDF text: {tr_char}"
    assert "Ayşe Yılmaz" in extracted
    assert "16." in extracted
    assert "Sayfa 2 /" in extracted
