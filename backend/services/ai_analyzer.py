from __future__ import annotations

import json
import os
import re
from typing import Literal

import httpx

from schemas import (
    CareerPotential,
    CompetencyDimension,
    CVAnalysisResult,
    CVQualityEvaluation,
    EvidenceItem,
    ExtractedCVProfile,
    ImprovementItem,
    OverallScores,
    ProfessionalCompetency,
    QualityDimension,
    RiskItem,
    utc_now_iso,
)
from services.taxonomy import fold_tr

ACTION_VERBS_TR_EN = [
    "geliştirdim", "geliştirildi", "tasarladım", "yönettim", "liderlik ettim", "artırdım",
    "azalttım", "optimize ettim", "kurdum", "oluşturdum", "uyguladım", "sağladım",
    "iyileştirdim", "yürüttüm", "tamamladım", "kazandırdım", "otomatikleştirdim",
    "analiz ettim", "koordine ettim", "eğittim", "yayınladım", "planladım",
    "developed", "designed", "built", "led", "managed", "increased", "reduced",
    "optimized", "implemented", "automated", "launched", "improved", "delivered",
]

METRIC_RE = re.compile(
    r"(?:%\s*\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?\s*%|"
    r"\d+(?:[.,]\d+)?\s*(?:TL|TRY|USD|EUR|\$|€|bin|milyon|k\+|x|kat|"
    r"kullanıcı|müşteri|proje|kişi|saat|gün|ay|yıl|saniye|ms|adet))",
    flags=re.IGNORECASE,
)

LEGACY_TECH = {
    "php": "PHP ekosisteminde modern framework (Laravel/Symfony) veya Node/Python geçişi takip edilmeli.",
    "jquery": "Modern frontend çatıları (React/Next.js/Vue) ile güncellenmesi önerilir.",
    "vba": "Otomasyon için Python/Power Query/API tabanlı çözümlerle desteklenmesi faydalı olur.",
}


def _clamp(val: int | float) -> int:
    return max(0, min(100, int(round(val))))


def _status_from_score(score: int) -> Literal["Güçlü", "Orta", "Geliştirilmeli", "Eksik"]:
    if score >= 75:
        return "Güçlü"
    if score >= 55:
        return "Orta"
    if score >= 25:
        return "Geliştirilmeli"
    return "Eksik"


def _extract_evidence_snippets(raw_text: str, keywords: list[str], limit: int = 3) -> list[str]:
    snippets: list[str] = []
    if not raw_text:
        return snippets
    lines = [ln.strip() for ln in raw_text.splitlines() if len(ln.strip()) > 12]
    folded_kws = [fold_tr(k) for k in keywords if k]
    for line in lines:
        fl = fold_tr(line)
        if any(kw in fl for kw in folded_kws):
            snippet = line[:160].strip()
            if snippet not in snippets:
                snippets.append(snippet)
            if len(snippets) >= limit:
                break
    return snippets


def _detect_experience_level(profile: ExtractedCVProfile) -> Literal["Junior", "Mid", "Senior", "Lead", "Yönetici", "Belirsiz"]:
    years = profile.work_durations.total_years
    title_blob = fold_tr(
        " ".join([profile.profession or ""] + [e.title or "" for e in profile.work_experience])
    )
    if any(k in title_blob for k in ["direktor", "director", "head of", "cto", "cfo", "ceo", "vp", "mudur", "genel mudur"]):
        return "Yönetici"
    if any(k in title_blob for k in ["lead", "team lead", "takim lideri", "principal", "architect", "mimar", "staff"]):
        return "Lead"
    if years >= 6 or any(k in title_blob for k in ["senior", "kidemli", "sr."]):
        return "Senior"
    if years >= 2.5:
        return "Mid"
    if years > 0 or profile.work_experience:
        return "Junior"
    return "Belirsiz"


def _build_career_paths(profile: ExtractedCVProfile, exp_level: str) -> CareerPotential:
    prof = (profile.profession or "").strip()
    fp = fold_tr(prof)
    skills_set = set(profile.technical_skills + profile.software_tools)

    if any(k in fp for k in ["veri bilim", "data scien", "yapay zeka", "machine learning", "ml", "ai"]):
        alt = ["Makine Öğrenmesi Mühendisi", "Veri Analisti", "AI Ürün Yöneticisi", "Veri Mühendisi"]
        upper = ["Kıdemli Veri Bilimci", "Lead Data Scientist", "Head of Data & AI", "Applied Scientist"]
        specs = ["LLM / Üretken Yapay Zeka (RAG)", "MLOps ve Üretim Dağıtımı", "Zaman Serisi ve Talep Tahmini"]
        remote_note = "Yüksek (Küresel uzaktan pozisyonlar ve uluslararası danışmanlık fırsatları güçlüdür)."
    elif any(k in fp for k in ["yazilim", "software", "backend", "frontend", "full stack", "developer"]):
        alt = ["Çözüm Mimarı", "DevOps Mühendisi", "Teknik Ürün Yöneticisi", "Veri Mühendisi"]
        upper = ["Kıdemli Yazılım Mühendisi", "Tech Lead", "Software Architect", "Engineering Manager"]
        specs = ["Bulut-Doğal Mikroservisler", "Yapay Zeka Destekli Uygulama Geliştirme", "Yüksek Trafikli Sistem Tasarımı"]
        remote_note = "Çok Yüksek (Hem yerel hibrit hem küresel uzaktan yazılım pazarı geniştir)."
    elif any(k in fp for k in ["veri analist", "data analyst", "is zekasi", "bi"]):
        alt = ["İş Analisti", "Ürün Analisti", "Veri Bilimci", "Finansal Analist"]
        upper = ["Kıdemli Veri Analisti", "Analytics Lead", "BI Yöneticisi", "Head of Analytics"]
        specs = ["Ürün ve Büyüme Analitiği", "Otomatik Raporlama ve dbt/SQL", "Tahmine Dayalı Analitik"]
        remote_note = "Yüksek (Analitik ekiplerin büyük bölümü hibrit veya tamamen uzaktan çalışmaktadır)."
    elif any(k in fp for k in ["finans", "muhasebe", "denetim", "financial"]):
        alt = ["İş Geliştirme Uzmanı", "Bütçe ve Raporlama Uzmanı", "Risk Analisti", "ERP Danışmanı"]
        upper = ["Finans Müdürü", "FP&A Lead", "Finans Direktörü", "CFO"]
        specs = ["Finansal Modelleme ve Değerleme", "Otomasyon ve Power BI ile Finansal Analitik", "Sürdürülebilirlik (ESG) Raporlama"]
        remote_note = "Orta (Özellikle raporlama ve analiz odaklı roller hibrit/uzaktan çalışmaya uygundur)."
    elif any(k in fp for k in ["pazarlama", "marketing", "seo", "dijital"]):
        alt = ["Büyüme (Growth) Uzmanı", "Ürün Pazarlama Yöneticisi", "CRM Analisti", "E-Ticaret Uzmanı"]
        upper = ["Dijital Pazarlama Müdürü", "Growth Lead", "Head of Marketing", "CMO"]
        specs = ["Veri Odaklı Performans Pazarlaması", "Pazarlama Otomasyonu ve Yapay Zeka", "Müşteri Yaşam Boyu Değeri (LTV)"]
        remote_note = "Yüksek (Dijital pazarlama rollerinde uzaktan ve proje bazlı çalışma yaygındır)."
    elif any(k in fp for k in ["insan kaynak", "hr", "ise alim", "recruit"]):
        alt = ["Yetenek Kazanımı Uzmanı", "İşveren Markası Uzmanı", "Organizasyonel Gelişim Uzmanı", "Eğitim & Gelişim Uzmanı"]
        upper = ["İK İş Ortağı (HRBP)", "İK Müdürü", "People & Culture Lead", "CHRO"]
        specs = ["İK Analitiği (People Analytics)", "Teknik İşe Alım", "Yetenek Yönetimi ve OKR"]
        remote_note = "Orta-Yüksek (Özellikle işe alım ve İK analitiği rollerinde uzaktan imkanlar artmaktadır)."
    else:
        alt = ["İş Analisti", "Proje Yöneticisi", "Operasyon Uzmanı", "Süreç Geliştirme Uzmanı"]
        upper = [f"Kıdemli {prof}" if prof else "Kıdemli Uzman", "Ekip Lideri", "Birim Yöneticisi", "Direktör"]
        specs = ["Veri Destekli Karar Alma", "Dijital Dönüşüm ve Otomasyon", "Proje ve Paydaş Yönetimi"]
        remote_note = "Orta (Pozisyonun dijitalleşebilirlik düzeyine bağlı olarak hibrit/uzaktan seçenekler değerlendirilebilir)."

    mgmt_count = len(profile.management_skills)
    if exp_level in {"Lead", "Yönetici"} or mgmt_count >= 3:
        mgr_pot = "Güçlü yöneticilik ve ekip liderliği sinyalleri mevcut. İnsan yönetimi, bütçe/KPI sahipliği ve stratejik yol haritası örnekleri vurgulanarak üst yönetim rollerine geçiş desteklenebilir."
    elif mgmt_count >= 1 or profile.work_durations.total_years >= 3:
        mgr_pot = "Gelişmekte olan liderlik potansiyeli var. Takım içi mentorluk, proje sahipliği ve paydaş iletişimi somut çıktılarla belgelendikçe Team Lead rollerine uygunluk artar."
    else:
        mgr_pot = "Mevcut profil öncelikle bireysel katkı (IC) ve uzmanlaşma aşamasındadır. Teknik/fonksiyonel derinlik kazandıktan sonra küçük proje gruplarına liderlik ederek yöneticilik yolu açılabilir."

    skill_note = f"{len(skills_set)} doğrulanabilir teknik/araç yetkinliği" if skills_set else "sınırlı teknik anahtar kelime"
    fit_summary = (
        f"Profil '{prof or 'Belirtilmemiş Rol'}' için {profile.work_durations.total_years} yıl hesaplanan deneyim, "
        f"{len(profile.work_experience)} iş kaydı ve {skill_note} üzerinden değerlendirilmiştir."
    )

    return CareerPotential(
        mevcut_pozisyona_uygunluk=fit_summary,
        alternatif_meslekler=alt,
        ust_pozisyonlar=upper,
        uzmanlasma_alanlari=specs,
        yonetici_potansiyeli=mgr_pot,
        uzaktan_calisma_firsatlari=remote_note,
    )


def _local_nlp_rubric_analyze(
    profile: ExtractedCVProfile,
    target_role: str | None = None,
    market_skills: list[str] | None = None,
) -> CVAnalysisResult:
    raw = profile.raw_text or ""
    folded = fold_tr(raw)
    evidence_warnings: list[str] = []

    if profile.ocr_note:
        evidence_warnings.append(profile.ocr_note)
    if profile.char_count < 150:
        evidence_warnings.append(
            "CV metni oldukça kısa (150 karakterin altında). Puanlar sınırlı metin verisi üzerinden muhafazakâr olarak hesaplanmıştır."
        )
    if profile.missing_fields:
        evidence_warnings.append(
            f"Ayrıştırılamayan veya CV'de bulunmayan alanlar: {', '.join(profile.missing_fields)}."
        )

    exp_level = _detect_experience_level(profile)
    years = profile.work_durations.total_years
    tech_count = len(profile.technical_skills)
    tool_count = len(profile.software_tools)
    proj_count = len(profile.projects)
    cert_count = len(profile.certificates)
    edu_count = len(profile.education)
    exp_count = len(profile.work_experience)
    lang_count = len(profile.languages)
    mgmt_count = len(profile.management_skills)
    soft_count = len(profile.soft_skills)

    # Action verbs & measurable metrics
    action_hits = [v for v in ACTION_VERBS_TR_EN if fold_tr(v) in folded]
    metric_matches = METRIC_RE.findall(raw)
    metric_snippets = _extract_evidence_snippets(raw, [m.strip() for m in metric_matches[:8]], limit=4)

    # Market keyword overlap if provided
    market_clean = [m.strip() for m in (market_skills or []) if m.strip()]
    profile_all_folded = {fold_tr(s) for s in (profile.technical_skills + profile.software_tools + profile.management_skills + profile.soft_skills)}
    market_overlap = [m for m in market_clean if fold_tr(m) in profile_all_folded]

    # --- Category A: Professional Competency ---
    s_mesleki = _clamp(20 + (22 if profile.profession else 0) + min(28, exp_count * 10) + min(20, tech_count * 2.5) + (10 if edu_count else 0))
    s_teknik = _clamp(15 + min(55, tech_count * 6) + min(30, tool_count * 4))
    s_deneyim = _clamp(15 + min(55, years * 9) + min(20, exp_count * 5) + (10 if any(e.is_current for e in profile.work_experience) else 0))
    s_uzmanlik = _clamp(20 + (20 if profile.specialization else 0) + min(30, proj_count * 10) + min(20, cert_count * 8) + min(10, tech_count))
    s_sektorel = _clamp(25 + min(35, exp_count * 12) + (15 if profile.specialization else 0) + min(25, len(metric_matches) * 5))
    s_proje = _clamp(10 + min(65, proj_count * 22) + (15 if any(p.technologies for p in profile.projects) else 0) + (10 if any(p.url for p in profile.projects) else 0))

    prof_comp = ProfessionalCompetency(
        mesleki_yeterlilik=CompetencyDimension(
            score=s_mesleki,
            assessment=f"Tespit edilen rol: '{profile.profession or 'Belirtilmemiş'}'. {exp_count} iş deneyimi ve {edu_count} eğitim kaydı mevcut.",
            evidence=[e for e in [profile.profession, profile.specialization] if e] + [e.raw_text[:120] for e in profile.work_experience[:2]],
        ),
        teknik_bilgi=CompetencyDimension(
            score=s_teknik,
            assessment=f"{tech_count} teknik beceri ve {tool_count} yazılım/araç doğrudan CV metninde eşleşti.",
            evidence=(profile.technical_skills[:5] + profile.software_tools[:4]),
        ),
        deneyim_seviyesi=CompetencyDimension(
            score=s_deneyim,
            assessment=f"Tarih aralıklarından hesaplanan toplam deneyim: {years} yıl (tahmini seviye: {exp_level}).",
            evidence=[f"{e.role or 'Rol'}: {e.period} ({e.years} yıl)" for e in profile.work_durations.entries[:4]]
            or (["Tarih aralığı tespit edilemedi."] if not profile.work_durations.entries else []),
        ),
        uzmanlik_derinligi=CompetencyDimension(
            score=s_uzmanlik,
            assessment=f"Uzmanlık alanı: '{profile.specialization or 'Açıkça belirtilmemiş'}'. {cert_count} sertifika ve {proj_count} proje bulundu.",
            evidence=([profile.specialization] if profile.specialization else []) + profile.certificates[:3],
        ),
        sektorel_bilgi=CompetencyDimension(
            score=s_sektorel,
            assessment=f"İş geçmişi ve {len(metric_matches)} nicel ifade üzerinden sektörel hakimiyet sinyali ölçüldü.",
            evidence=metric_snippets[:3],
        ),
        proje_deneyimi=CompetencyDimension(
            score=s_proje,
            assessment=f"CV'de {proj_count} proje bölümü kaydı ayrıştırıldı." if proj_count else "Ayrı bir proje bölümü veya proje kaydı tespit edilemedi.",
            evidence=[f"{p.name}: {p.description[:90]}" for p in profile.projects[:3]],
        ),
    )

    # --- Category B: CV Quality ---
    found_sections = sum([
        bool(profile.full_name),
        bool(profile.contact_email or profile.contact_phone),
        bool(edu_count),
        bool(exp_count),
        bool(tech_count or tool_count),
        bool(cert_count),
        bool(lang_count),
        bool(proj_count),
    ])
    s_duzen = _clamp(25 + found_sections * 9 + (5 if 400 <= profile.char_count <= 9000 else 0))
    s_butunluk = _clamp(round(((13 - len(profile.missing_fields)) / 13.0) * 100))
    s_dil = _clamp(35 + min(35, len(action_hits) * 7) + (15 if profile.char_count >= 500 else 0) + (15 if soft_count >= 2 else 0))
    s_ats = _clamp(
        20
        + (12 if profile.contact_email else 0)
        + (8 if profile.contact_phone else 0)
        + (10 if edu_count else 0)
        + (15 if exp_count else 0)
        + min(20, (tech_count + tool_count) * 2)
        + (10 if profile.extraction_method == "text" else 0)
        + (5 if profile.location else 0)
    )
    if market_clean:
        kw_ratio = len(market_overlap) / max(1, len(market_clean))
        s_kw = _clamp(25 + kw_ratio * 75)
        kw_note = f"Piyasadaki {len(market_clean)} anahtar kelimeden {len(market_overlap)} tanesi CV'de geçiyor."
        kw_ev = market_overlap[:6]
    else:
        s_kw = _clamp(20 + min(70, (tech_count + tool_count) * 5))
        kw_note = f"CV genelinde {tech_count + tool_count} teknik/araç anahtar kelimesi tespit edildi (canlı piyasa karşılaştırması henüz uygulanmadı)."
        kw_ev = (profile.technical_skills + profile.software_tools)[:6]

    s_olculebilir = _clamp(15 + min(85, len(metric_matches) * 18))
    s_eksik = _clamp(100 - len(profile.missing_fields) * 11)

    cv_quality = CVQualityEvaluation(
        duzen=QualityDimension(
            score=s_duzen,
            status=_status_from_score(s_duzen),
            note=f"8 temel CV bileşeninden {found_sections} tanesi okunabilir biçimde ayrıştırıldı ({profile.page_count} sayfa, {profile.char_count} karakter).",
            evidence=[f"Okuma yöntemi: {profile.extraction_method}", f"Sayfa sayısı: {profile.page_count}"],
        ),
        icerik_butunlugu=QualityDimension(
            score=s_butunluk,
            status=_status_from_score(s_butunluk),
            note=f"13 zorunlu profil alanından {13 - len(profile.missing_fields)} tanesi dolduruldu.",
            evidence=[f"Eksik: {', '.join(profile.missing_fields)}"] if profile.missing_fields else ["Tüm 13 ana alan tespit edildi."],
        ),
        dil_ve_anlatim=QualityDimension(
            score=s_dil,
            status=_status_from_score(s_dil),
            note=f"Metinde {len(action_hits)} eylem fiili tespit edildi.",
            evidence=_extract_evidence_snippets(raw, action_hits[:6], limit=3) or action_hits[:4],
        ),
        ats_uyumlulugu=QualityDimension(
            score=s_ats,
            status=_status_from_score(s_ats),
            note=(
                "PDF metin katmanı doğrudan okunabildiğinden ATS uyumluluğu desteklenmektedir."
                if profile.extraction_method == "text"
                else "Taranmış/hibrit PDF tespit edildi; metin tabanlı ATS uyumlu PDF önerilir."
            ),
            evidence=[x for x in [
                f"E-posta: {profile.contact_email}" if profile.contact_email else "E-posta bulunamadı",
                f"Telefon: {profile.contact_phone}" if profile.contact_phone else "Telefon bulunamadı",
                f"Lokasyon: {profile.location}" if profile.location else "Lokasyon belirtilmemiş",
            ]],
        ),
        anahtar_kelime_kullanimi=QualityDimension(
            score=s_kw,
            status=_status_from_score(s_kw),
            note=kw_note,
            evidence=kw_ev,
        ),
        olculebilir_basari_ifadeleri=QualityDimension(
            score=s_olculebilir,
            status=_status_from_score(s_olculebilir),
            note=(
                f"Metinde {len(metric_matches)} nicel/ölçülebilir ifade tespit edildi."
                if metric_matches
                else "Yüzde, tutar veya sayısal etki içeren ölçülebilir başarı ifadesi bulunamadı."
            ),
            evidence=metric_snippets[:4],
        ),
        eksik_bolumler=QualityDimension(
            score=s_eksik,
            status=_status_from_score(s_eksik),
            note="Eksik tespit edilen bölümler tamamlandığında değerlendirme doğruluğu yükselir." if profile.missing_fields else "Kritik bölüm eksiği saptanmadı.",
            evidence=profile.missing_fields[:6],
        ),
    )

    # --- Category C: Career Potential ---
    career_potential = _build_career_paths(profile, exp_level)

    # --- Category D: Strengths ---
    strengths: list[EvidenceItem] = []
    if tech_count + tool_count >= 5:
        strengths.append(
            EvidenceItem(
                title="Geniş Teknik ve Araç Yetkinliği",
                detail=f"CV'de toplam {tech_count} teknik beceri ve {tool_count} yazılım/araç açıkça yer alıyor.",
                impact="Yüksek",
                evidence=(profile.technical_skills + profile.software_tools)[:8],
            )
        )
    if metric_matches:
        strengths.append(
            EvidenceItem(
                title="Ölçülebilir Başarı Anlatımı",
                detail=f"Sorumluluklar {len(metric_matches)} sayısal/nicel gösterge ile desteklenmiş.",
                impact="Yüksek",
                evidence=metric_snippets[:3],
            )
        )
    if years >= 3:
        strengths.append(
            EvidenceItem(
                title="Süreklilik Gösteren İş Deneyimi",
                detail=f"Hesaplanan toplam deneyim süresi {years} yıl olup {exp_level} seviyesine işaret etmektedir.",
                impact="Yüksek" if years >= 5 else "Orta",
                evidence=[f"{e.role or 'Rol'} @ {e.company or 'Şirket'} ({e.period})" for e in profile.work_durations.entries[:3]],
            )
        )
    if proj_count >= 1:
        strengths.append(
            EvidenceItem(
                title="Uygulamalı Proje Portföyü",
                detail=f"{proj_count} proje kaydı teorik bilginin pratiğe döküldüğünü gösteriyor.",
                impact="Orta",
                evidence=[p.name for p in profile.projects[:4]],
            )
        )
    if cert_count >= 1:
        strengths.append(
            EvidenceItem(
                title="Sertifikasyon ile Desteklenen Uzmanlık",
                detail=f"Belirtilen {cert_count} sertifika sürekli gelişim ve mesleki odak göstergesidir.",
                impact="Orta",
                evidence=profile.certificates[:4],
            )
        )
    if lang_count >= 2:
        strengths.append(
            EvidenceItem(
                title="Çok Dilli İletişim Kapasitesi",
                detail="Birden fazla dil bilgisi uluslararası ekiplerde ve uzaktan rollerde rekabet avantajı sağlar.",
                impact="Orta",
                evidence=[f"{l.language} ({l.level or 'seviye belirtilmemiş'})" for l in profile.languages[:4]],
            )
        )
    if not strengths:
        strengths.append(
            EvidenceItem(
                title="Temel Profil Yapısı Oluşturulmuş",
                detail="CV yüklendi ve temel metin ayrıştırması tamamlandı; daha fazla somut veri eklendiğinde güçlü yönler netleşecektir.",
                impact="Düşük",
                evidence=[profile.raw_text_preview[:120]] if profile.raw_text_preview else [],
            )
        )

    # --- Category E: Improvements ---
    improvements: list[ImprovementItem] = []
    if len(metric_matches) < 2:
        improvements.append(
            ImprovementItem(
                title="Ölçülebilir Başarı Metrikleri Ekleyin",
                detail="Her iş deneyiminde 'ne yaptım' yerine '%, süre, maliyet veya gelir etkisi' içeren en az 1–2 somut sonuç cümlesi kullanın.",
                priority="Yüksek",
                evidence=[f"Tespit edilen nicel ifade sayısı: {len(metric_matches)}"],
            )
        )
    if not cert_count:
        improvements.append(
            ImprovementItem(
                title="Güncel Sertifikasyon Bölümü Oluşturun",
                detail="Hedef rolde geçerliliği yüksek bulut, veri, güvenlik veya yönetim sertifikalarıyla profilinizi doğrulayın.",
                priority="Yüksek",
                evidence=["CV'de 'certificates' bölümü boş veya tespit edilemedi."],
            )
        )
    if not proj_count:
        improvements.append(
            ImprovementItem(
                title="Somut Proje ve Portföy Bağlantıları Ekleyin",
                detail="GitHub, canlı demo veya vaka çalışması bağlantıları içeren 2–3 ana proje maddesi teknik güvenilirliği artırır.",
                priority="Orta",
                evidence=["CV'de 'projects' kaydı bulunamadı."],
            )
        )
    if not profile.contact_email or not profile.contact_phone:
        improvements.append(
            ImprovementItem(
                title="Eksik İletişim Bilgilerini Tamamlayın",
                detail="E-posta ve telefon numarasının üst bilgi (header) alanında düz metin olarak yer alması ATS taraması için kritiktir.",
                priority="Yüksek",
                evidence=[
                    "E-posta eksik" if not profile.contact_email else "E-posta mevcut",
                    "Telefon eksik" if not profile.contact_phone else "Telefon mevcut",
                ],
            )
        )
    if not profile.management_skills and years >= 2:
        improvements.append(
            ImprovementItem(
                title="Liderlik ve Süreç Sahipliği İfadelerini Güçlendirin",
                detail="Proje koordinasyonu, ekip içi mentorluk veya Agile/Scrum deneyiminiz varsa açıkça belirtin.",
                priority="Orta",
                evidence=["CV'de yönetim/liderlik becerisi tespit edilemedi."],
            )
        )
    if profile.extraction_method != "text":
        improvements.append(
            ImprovementItem(
                title="ATS Uyumlu Metin Tabanlı PDF Kullanın",
                detail="Görsel/taranmış PDF'ler bazı işe alım yazılımlarında (ATS) okunamayabilir; doğrudan Word/Docs/LaTeX çıktısı tercih edin.",
                priority="Yüksek",
                evidence=[f"Okuma yöntemi: {profile.extraction_method}"],
            )
        )
    if not improvements:
        improvements.append(
            ImprovementItem(
                title="Hedef İlana Özel Anahtar Kelime Uyarlaması Yapın",
                detail="Başvurduğunuz her pozisyonun ilanındaki en kritik 3–5 terimi özet ve deneyim maddelerinde doğal biçimde eşleştirin.",
                priority="Düşük",
                evidence=["Temel CV kalitesi güçlü; ince ayar optimizasyonu önerilir."],
            )
        )

    # --- Category F: Risk Analysis ---
    risks: list[RiskItem] = []
    # 1. Outdated skills
    legacy_hits = [k for k in LEGACY_TECH if fold_tr(k) in folded]
    if legacy_hits:
        risks.append(
            RiskItem(
                category="Güncelliğini Kaybeden Beceriler",
                level="Orta",
                description=f"CV'de eski nesil/bakım odaklı teknolojilere rastlandı: {', '.join(legacy_hits)}.",
                evidence=legacy_hits,
                mitigation=" ".join(LEGACY_TECH[k] for k in legacy_hits),
            )
        )
    else:
        risks.append(
            RiskItem(
                category="Güncelliğini Kaybeden Beceriler",
                level="Düşük",
                description="CV'de belirgin şekilde modası geçmiş bir teknoloji kümesi saptanmadı.",
                evidence=profile.technical_skills[:4],
                mitigation="Yılda en az iki kez hedef ilanlardaki yükselen araçları (AI/bulut/otomasyon) gözden geçirin.",
            )
        )

    # 2. Competition risk
    comp_level: Literal["Yüksek", "Orta", "Düşük"] = "Yüksek" if (years < 2 and cert_count == 0) else ("Orta" if years < 5 else "Düşük")
    risks.append(
        RiskItem(
            category="Rekabet Yoğunluğu",
            level=comp_level,
            description=(
                "Giriş/orta seviyede aday havuzu geniştir; farklılaştırıcı proje, ölçülebilir çıktı ve sertifikasyon eksikliği görünürlüğü azaltır."
                if comp_level != "Düşük"
                else "Kıdem seviyesi rekabet avantajı sağlasa da stratejik etki ve güncel teknoloji hakimiyeti belirleyici olmaya devam eder."
            ),
            evidence=[f"Hesaplanan deneyim: {years} yıl", f"Sertifika sayısı: {cert_count}", f"Proje sayısı: {proj_count}"],
            mitigation="Niş bir uzmanlık alanı belirleyip ölçülebilir vaka çalışmaları ve sektör onaylı sertifikalarla farklılaşın.",
        )
    )

    # 3. Demand decline risk
    demand_level: Literal["Yüksek", "Orta", "Düşük"] = "Orta" if tech_count < 3 else "Düşük"
    risks.append(
        RiskItem(
            category="Talep Düşüşü Riski",
            level=demand_level,
            description=(
                "Teknik ve dijital araç çeşitliliği sınırlı görünüyor; tekil/rutin görevlere dayalı rollerde talep daralması yaşanabilir."
                if demand_level == "Orta"
                else "Çoklu yetkinlik seti farklı sektörlere ve gelişen rollere uyum sağlamayı kolaylaştırıyor."
            ),
            evidence=profile.technical_skills[:5] or ["Az sayıda teknik yetkinlik tespit edildi"],
            mitigation="Canlı iş piyasası araştırmasında en yüksek frekanslı 3 yetkinliği öğrenme planına ekleyin.",
        )
    )

    # 4. Automation / AI impact
    has_ai_signal = bool(set(profile.technical_skills) & {"Artificial Intelligence", "Machine Learning", "LLM / Generative AI", "NLP", "Deep Learning", "Data Science"})
    ai_level: Literal["Yüksek", "Orta", "Düşük"] = "Düşük" if has_ai_signal else "Orta"
    risks.append(
        RiskItem(
            category="Otomasyon ve Yapay Zeka Etkisi",
            level=ai_level,
            description=(
                "Profilde doğrudan yapay zeka / veri bilimi becerileri yer alıyor; bu durum otomasyon riskini fırsata çeviriyor."
                if has_ai_signal
                else "Rutin analiz, raporlama ve kodlama görevleri üretken yapay zeka araçlarıyla hızla otomatikleşmektedir."
            ),
            evidence=list(set(profile.technical_skills) & {"Artificial Intelligence", "Machine Learning", "LLM / Generative AI", "NLP", "Deep Learning", "Data Science"}) or ["Doğrudan AI/LLM aracı belirtilmemiş"],
            mitigation="Alanınıza özgü yapay zeka iş akışlarını (ör. AI destekli geliştirme, veri analitiği veya otomasyon) günlük çıktınıza entegre edip CV'de vurgulayın.",
        )
    )

    # 5. Missing certifications
    cert_risk_level: Literal["Yüksek", "Orta", "Düşük"] = "Yüksek" if cert_count == 0 else ("Orta" if cert_count == 1 else "Düşük")
    risks.append(
        RiskItem(
            category="Eksik Sertifikasyonlar",
            level=cert_risk_level,
            description=(
                "CV'de herhangi bir mesleki sertifika bulunamadı; bu durum kurumsal ön elemede dezavantaj yaratabilir."
                if cert_count == 0
                else f"{cert_count} sertifika tespit edildi; hedef role özgü ileri seviye sertifikalarla pekiştirilebilir."
            ),
            evidence=profile.certificates[:3] or ["Sertifika kaydı yok"],
            mitigation="BTK Akademi, Coursera, AWS, Microsoft Learn veya Google Cloud üzerinden doğrulanabilir sertifikalar edinin.",
        )
    )

    # Overall scores
    career_fit = _clamp(0.35 * s_mesleki + 0.30 * s_deneyim + 0.20 * s_uzmanlik + 0.15 * s_kw)
    cv_q_score = _clamp((s_duzen + s_butunluk + s_dil + s_ats + s_olculebilir) / 5.0)
    tech_comp = _clamp(0.55 * s_teknik + 0.25 * s_proje + 0.20 * s_uzmanlik)
    market_comp = _clamp(0.35 * s_kw + 0.25 * tech_comp + 0.20 * s_deneyim + 0.20 * (min(100, cert_count * 35 + 30)))
    growth_pot = _clamp(0.35 * s_uzmanlik + 0.25 * s_proje + 0.20 * (75 if has_ai_signal else 55) + 0.20 * s_dil)

    role_label = target_role or profile.profession or "Belirtilmemiş Pozisyon"
    summary = (
        f"Bu değerlendirme '{role_label}' odağında yerel Türkçe NLP/rubrik motoru tarafından CV metnindeki doğrulanabilir "
        f"kanıtlara dayanılarak üretilmiştir. Tahmini deneyim seviyesi: {exp_level} ({years} yıl). "
        f"Öne çıkan puanlar — CV Kalitesi: {cv_q_score}/100, ATS Uyumluluğu: {s_ats}/100, "
        f"Teknik Yetkinlik: {tech_comp}/100, Kariyer Uyumu: {career_fit}/100. "
        f"{len(profile.missing_fields)} eksik alan tespit edilmiş olup yüksek öncelikli iyileştirme önerileri rapora eklenmiştir."
    )

    return CVAnalysisResult(
        professional_competency=prof_comp,
        cv_quality=cv_quality,
        career_potential=career_potential,
        strengths=strengths,
        improvements=improvements,
        risk_analysis=risks,
        ats_score=s_ats,
        experience_level=exp_level,
        overall_scores=OverallScores(
            career_fit=career_fit,
            cv_quality=cv_q_score,
            technical_competency=tech_comp,
            market_competitiveness=market_comp,
            growth_potential=growth_pot,
        ),
        executive_summary=summary,
        analysis_mode="local_nlp_rubric",
        model_used="local-turkish-rubric-v1",
        analyzed_at=utc_now_iso(),
        evidence_warnings=evidence_warnings,
    )


def _try_llm_analyze(
    profile: ExtractedCVProfile,
    target_role: str | None,
    market_skills: list[str] | None,
) -> CVAnalysisResult | None:
    """Attempt server-side structured JSON LLM analysis if an API key is configured."""
    openai_key = os.getenv("OPENAI_API_KEY")
    gemini_key = os.getenv("GEMINI_API_KEY")
    anthropic_key = os.getenv("ANTHROPIC_API_KEY")

    if not any([openai_key, gemini_key, anthropic_key]):
        return None

    schema_json = json.dumps(CVAnalysisResult.model_json_schema(), ensure_ascii=False)
    profile_json = json.dumps(
        profile.model_dump(exclude={"raw_text"}),
        ensure_ascii=False,
    )
    user_prompt = (
        "Aşağıdaki ayrıştırılmış CV profili ve metnini değerlendir. "
        "KURALLAR:\n"
        "1. Tüm metinler doğal Türkçe olmalıdır.\n"
        "2. Metinde olmayan hiçbir derece, şirket, beceri veya başarı uydurma.\n"
        "3. Her güçlü yön, gelişim alanı ve risk maddesinde CV'den gerçek kanıt (evidence) alıntıla.\n"
        "4. Sadece aşağıdaki JSON şemasına birebir uyan geçerli bir JSON nesnesi döndür.\n"
        f"Hedef Rol: {target_role or profile.profession or 'Belirtilmedi'}\n"
        f"Piyasa Becerileri: {', '.join(market_skills or []) or 'Sağlanmadı'}\n"
        f"PROFİL:\n{profile_json[:4500]}\n"
        f"HAM METİN (ilk 3500 karakter):\n{(profile.raw_text or '')[:3500]}\n"
        f"JSON ŞEMASI:\n{schema_json[:4000]}"
    )

    try:
        with httpx.Client(timeout=35.0) as client:
            if openai_key:
                model = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
                resp = client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {openai_key}"},
                    json={
                        "model": model,
                        "temperature": 0.1,
                        "response_format": {"type": "json_object"},
                        "messages": [
                            {"role": "system", "content": "Kıdemli Türkçe İK ve kariyer analisti. Yalnızca JSON üret."},
                            {"role": "user", "content": user_prompt},
                        ],
                    },
                )
                if resp.status_code == 200:
                    payload = json.loads(resp.json()["choices"][0]["message"]["content"])
                    payload["analysis_mode"] = "llm"
                    payload["model_used"] = model
                    payload["analyzed_at"] = utc_now_iso()
                    return CVAnalysisResult.model_validate(payload)

            if gemini_key:
                model = os.getenv("GEMINI_MODEL", "gemini-2.0-flash")
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={gemini_key}"
                resp = client.post(
                    url,
                    json={
                        "contents": [{"parts": [{"text": user_prompt}]}],
                        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.1},
                    },
                )
                if resp.status_code == 200:
                    txt = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                    payload = json.loads(txt)
                    payload["analysis_mode"] = "llm"
                    payload["model_used"] = model
                    payload["analyzed_at"] = utc_now_iso()
                    return CVAnalysisResult.model_validate(payload)

            if anthropic_key:
                model = os.getenv("ANTHROPIC_MODEL", "claude-3-5-sonnet-latest")
                resp = client.post(
                    "https://api.anthropic.com/v1/messages",
                    headers={
                        "x-api-key": anthropic_key,
                        "anthropic-version": "2023-06-01",
                    },
                    json={
                        "model": model,
                        "max_tokens": 3500,
                        "temperature": 0.1,
                        "system": "Kıdemli Türkçe İK ve kariyer analisti. Sadece ham JSON döndür.",
                        "messages": [{"role": "user", "content": user_prompt}],
                    },
                )
                if resp.status_code == 200:
                    txt = resp.json()["content"][0]["text"].strip()
                    if txt.startswith("```"):
                        txt = re.sub(r"^```(?:json)?|```$", "", txt, flags=re.MULTILINE).strip()
                    payload = json.loads(txt)
                    payload["analysis_mode"] = "llm"
                    payload["model_used"] = model
                    payload["analyzed_at"] = utc_now_iso()
                    return CVAnalysisResult.model_validate(payload)
    except Exception:
        return None
    return None


def analyze_cv_profile(
    profile: ExtractedCVProfile,
    target_role: str | None = None,
    market_skills: list[str] | None = None,
) -> CVAnalysisResult:
    """Run LLM analysis when configured; otherwise use deterministic evidence-backed local NLP rubric."""
    llm_result = _try_llm_analyze(profile, target_role, market_skills)
    if llm_result is not None:
        return llm_result
    return _local_nlp_rubric_analyze(profile, target_role, market_skills)
