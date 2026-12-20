from __future__ import annotations

from urllib.parse import quote_plus

from schemas import (
    CareerRoadmapResult,
    CVAnalysisResult,
    ExtractedCVProfile,
    LearningResource,
    RoadmapItem,
    SkillComparisonResult,
    utc_now_iso,
)
from services.taxonomy import fold_tr


def _resources_for_skill(skill: str) -> list[LearningResource]:
    f = fold_tr(skill)
    q = quote_plus(skill)

    if "aws" in f:
        return [
            LearningResource(name="AWS Skill Builder (Ücretsiz Temel Eğitim)", url="https://skillbuilder.aws/", type="Platform"),
            LearningResource(name="Coursera – AWS Cloud Courses", url=f"https://www.coursera.org/search?query={q}", type="Kurs"),
        ]
    if "azure" in f:
        return [
            LearningResource(name="Microsoft Learn – Azure Yol Haritası", url="https://learn.microsoft.com/tr-tr/training/azure/", type="Resmi Doküman"),
            LearningResource(name="Coursera – Microsoft Azure", url=f"https://www.coursera.org/search?query={q}", type="Kurs"),
        ]
    if "gcp" in f or "google cloud" in f:
        return [
            LearningResource(name="Google Cloud Skills Boost", url="https://www.cloudskillsboost.google/", type="Platform"),
            LearningResource(name="Coursera – Google Cloud", url=f"https://www.coursera.org/search?query={q}", type="Kurs"),
        ]
    if any(k in f for k in ["machine learning", "data science", "deep learning", "nlp", "python", "pandas", "scikit", "tensorflow", "pytorch", "llm"]):
        return [
            LearningResource(name="Kaggle Learn (Uygulamalı Mikro Kurslar)", url="https://www.kaggle.com/learn", type="Uygulama"),
            LearningResource(name="BTK Akademi – Veri Bilimi ve Python", url="https://www.btkakademi.gov.tr/portal/catalog", type="Türkçe Kurs"),
            LearningResource(name="Coursera – AI & Data", url=f"https://www.coursera.org/search?query={q}", type="Kurs"),
        ]
    if any(k in f for k in ["docker", "kubernetes", "ci/cd", "terraform", "linux"]):
        return [
            LearningResource(name="roadmap.sh – DevOps Yol Haritası", url="https://roadmap.sh/devops", type="Yol Haritası"),
            LearningResource(name="Microsoft Learn – Containers & Kubernetes", url="https://learn.microsoft.com/en-us/training/browse/?terms=kubernetes", type="Resmi Doküman"),
        ]
    if any(k in f for k in ["react", "next", "typescript", "javascript", "html", "css", "vue", "angular"]):
        return [
            LearningResource(name="MDN Web Docs", url="https://developer.mozilla.org/en-US/docs/Learn", type="Resmi Doküman"),
            LearningResource(name="freeCodeCamp", url="https://www.freecodecamp.org/learn/", type="Uygulama"),
            LearningResource(name="roadmap.sh – Frontend", url="https://roadmap.sh/frontend", type="Yol Haritası"),
        ]
    if any(k in f for k in ["sql", "power bi", "tableau", "excel", "data analysis"]):
        return [
            LearningResource(name="Microsoft Learn – Power BI & SQL", url="https://learn.microsoft.com/tr-tr/training/powerplatform/power-bi", type="Resmi Doküman"),
            LearningResource(name="BTK Akademi – Veri Analizi ve SQL", url="https://www.btkakademi.gov.tr/portal/catalog", type="Türkçe Kurs"),
        ]
    if any(k in f for k in ["fastapi", "django", "node", "java", "spring", "rest", "graphql", "postgresql"]):
        return [
            LearningResource(name="roadmap.sh – Backend Yol Haritası", url="https://roadmap.sh/backend", type="Yol Haritası"),
            LearningResource(name="freeCodeCamp – Backend APIs", url="https://www.freecodecamp.org/learn/", type="Uygulama"),
        ]
    return [
        LearningResource(name=f"Coursera – {skill}", url=f"https://www.coursera.org/search?query={q}", type="Kurs"),
        LearningResource(name="BTK Akademi Katalog", url="https://www.btkakademi.gov.tr/portal/catalog", type="Türkçe Kurs"),
    ]


def generate_career_roadmap(
    profile: ExtractedCVProfile,
    analysis: CVAnalysisResult,
    comparison: SkillComparisonResult | None = None,
    target_role: str | None = None,
) -> CareerRoadmapResult:
    """Create structured 0-3, 3-6, 6-12 month Turkish career development roadmap."""
    role = (target_role or profile.profession or "Hedef Uzmanlık Pozisyonu").strip()
    short_term: list[RoadmapItem] = []
    mid_term: list[RoadmapItem] = []
    long_term: list[RoadmapItem] = []

    missing_list = comparison.missing_skills if comparison else []
    high_missing = [m for m in missing_list if m.priority == "Yüksek"]
    other_missing = [m for m in missing_list if m.priority != "Yüksek"]

    # ------------------------------------------------------------------
    # SHORT TERM (0-3 Ay): Quick CV wins + ATS + top urgent skill gaps
    # ------------------------------------------------------------------
    if analysis.cv_quality.olculebilir_basari_ifadeleri.score < 70 or analysis.ats_score < 75:
        short_term.append(
            RoadmapItem(
                id="st-cv-ats",
                title="CV Metriklerini Güçlendir ve ATS Optimizasyonu Yap",
                category="CV ve Başvuru Kalitesi",
                why_needed=(
                    f"Mevcut ATS uyum puanınız {analysis.ats_score}/100 ve ölçülebilir başarı puanınız "
                    f"{analysis.cv_quality.olculebilir_basari_ifadeleri.score}/100 seviyesindedir."
                ),
                expected_benefit="İşe alım sistemlerinde (ATS) ön eleme geçme oranını ve mülakat davet sayısını belirgin biçimde artırır.",
                priority="Yüksek",
                estimated_duration="2 hafta",
                learning_resources=[
                    LearningResource(name="Coursera – Writing Winning Resumes", url="https://www.coursera.org/search?query=resume+writing", type="Kurs"),
                    LearningResource(name="roadmap.sh – Career Guides", url="https://roadmap.sh/", type="Rehber"),
                ],
            )
        )

    for idx, miss in enumerate(high_missing[:2], start=1):
        short_term.append(
            RoadmapItem(
                id=f"st-skill-{idx}",
                title=f"{miss.skill} Temel Yetkinliğini Tamamla",
                category="Teknik Beceri Açığı",
                why_needed=(
                    f"Gerçek iş ilanlarının %{miss.frequency_pct:.1f}'inde ({miss.demand_count} ilan) "
                    f"'{miss.skill}' talep ediliyor ancak CV'nizde yer almıyor."
                ),
                expected_benefit=f"'{role}' ilanlarındaki en kritik anahtar kelime açığını kapatır ve teknik eşleşme skorunu yükseltir.",
                priority="Yüksek",
                estimated_duration="4–6 hafta",
                learning_resources=_resources_for_skill(miss.skill),
            )
        )

    if len(short_term) < 2:
        short_term.append(
            RoadmapItem(
                id="st-keyword-portfolio",
                title=f"{role} İçin Hedeflenmiş Vaka Çalışması / Portföy Güncellemesi",
                category="Portföy ve Görünürlük",
                why_needed="İşverenler beceri listesi kadar uygulanmış ve ölçülebilir proje çıktılarını inceler.",
                expected_benefit="Teknik görüşmelerde somut kanıt sunma gücü kazandırır.",
                priority="Yüksek",
                estimated_duration="3–4 hafta",
                learning_resources=[
                    LearningResource(name="Kaggle – Gerçek Veri Setleri & Projeler", url="https://www.kaggle.com/datasets", type="Uygulama"),
                    LearningResource(name="freeCodeCamp – Proje Tabanlı Öğrenme", url="https://www.freecodecamp.org/learn/", type="Uygulama"),
                ],
            )
        )

    # ------------------------------------------------------------------
    # MID TERM (3-6 Ay): Deeper skills, certification, portfolio project
    # ------------------------------------------------------------------
    mid_targets = (high_missing[2:3] + other_missing[:2])[:2]
    for idx, miss in enumerate(mid_targets, start=1):
        mid_term.append(
            RoadmapItem(
                id=f"mt-skill-{idx}",
                title=f"{miss.skill} ile Uçtan Uca Uygulama Geliştir",
                category="Derinleşme ve Uygulama",
                why_needed=(
                    f"İlanların %{miss.frequency_pct:.1f}'inde geçen '{miss.skill}' becerisini yalnızca teorik değil proje çıktısıyla doğrulamak gerekir."
                ),
                expected_benefit="Orta vadede rakip adaylardan ayrışma sağlar ve mülakat vaka aşamalarında hız kazandırır.",
                priority="Orta" if miss.priority != "Yüksek" else "Yüksek",
                estimated_duration="6–8 hafta",
                learning_resources=_resources_for_skill(miss.skill),
            )
        )

    cert_missing = len(profile.certificates) == 0
    mid_term.append(
        RoadmapItem(
            id="mt-certification",
            title=f"{role} Alanında Tanınmış Sertifika Edin",
            category="Sertifikasyon",
            why_needed=(
                "CV'de doğrulanabilir bir mesleki sertifika bulunmuyor."
                if cert_missing
                else "Mevcut sertifikalarınızı bir üst seviye uzmanlık belgesiyle güncelleyerek kurumsal güvenilirliği artırabilirsiniz."
            ),
            expected_benefit="Özellikle kurumsal ve uluslararası başvurularda ön eleme avantajı sağlar.",
            priority="Yüksek" if cert_missing else "Orta",
            estimated_duration="8–10 hafta",
            learning_resources=[
                LearningResource(name="Microsoft Learn Sertifikasyonları", url="https://learn.microsoft.com/tr-tr/credentials/", type="Sertifika"),
                LearningResource(name="AWS Skill Builder & Certifications", url="https://aws.amazon.com/certification/", type="Sertifika"),
                LearningResource(name="Google Cloud Skills Boost", url="https://www.cloudskillsboost.google/", type="Sertifika"),
                LearningResource(name="BTK Akademi Sertifikalı Eğitimler", url="https://www.btkakademi.gov.tr/portal/catalog", type="Türkçe Sertifika"),
            ],
        )
    )

    mid_term.append(
        RoadmapItem(
            id="mt-ai-workflow",
            title="Üretken Yapay Zeka ve Otomasyon İş Akışlarını Rolüne Entegre Et",
            category="Geleceğe Hazırlık",
            why_needed="Risk analizinde vurgulandığı üzere rutin süreçler hızla yapay zeka destekli otomasyona evrilmektedir.",
            expected_benefit="Kişisel verimliliği artırırken CV'de güncel teknoloji adaptasyonunu kanıtlar.",
            priority="Orta",
            estimated_duration="4–6 hafta",
            learning_resources=[
                LearningResource(name="Coursera – Generative AI for Everyone", url="https://www.coursera.org/learn/generative-ai-for-everyone", type="Kurs"),
                LearningResource(name="Google Cloud – Gen AI Learning Path", url="https://www.cloudskillsboost.google/paths", type="Eğitim Yolu"),
            ],
        )
    )

    # ------------------------------------------------------------------
    # LONG TERM (6-12 Ay): Seniority, leadership, upper roles, global reach
    # ------------------------------------------------------------------
    upper_role = (
        analysis.career_potential.ust_pozisyonlar[0]
        if analysis.career_potential.ust_pozisyonlar
        else f"Kıdemli {role}"
    )
    spec_area = (
        analysis.career_potential.uzmanlasma_alanlari[0]
        if analysis.career_potential.uzmanlasma_alanlari
        else "Stratejik Uzmanlaşma"
    )

    long_term.append(
        RoadmapItem(
            id="lt-specialization",
            title=f"'{spec_area}' Alanında Uzmanlık Derinliği Oluştur",
            category="Uzmanlaşma",
            why_needed=f"Rekabette üst dilime çıkmak ve '{upper_role}' rolüne hazırlanmak için niş bir derinlik gerekir.",
            expected_benefit="Daha yüksek katma değerli projelere atanma ve ücret/pozisyon skalasında yükselme fırsatı sunar.",
            priority="Yüksek",
            estimated_duration="3–4 ay",
            learning_resources=[
                LearningResource(name="roadmap.sh – Uzmanlık Yol Haritaları", url="https://roadmap.sh/", type="Yol Haritası"),
                LearningResource(name="Coursera – Specializations", url=f"https://www.coursera.org/search?query={quote_plus(spec_area)}", type="Uzmanlık Programı"),
            ],
        )
    )

    long_term.append(
        RoadmapItem(
            id="lt-leadership",
            title="Proje Sahipliği, Mentorluk ve Teknik/Ekip Liderliği Becerilerini Geliştir",
            category="Liderlik ve Yönetim",
            why_needed=(
                "Mevcut yönetim becerisi sinyalleri sınırlı; üst pozisyonlarda teknik katkı kadar ekip ve paydaş yönetimi beklenir."
                if len(profile.management_skills) < 2
                else "Mevcut yönetim yetkinliklerini KPI/bütçe ve stratejik etki örnekleriyle kurumsal seviyeye taşımak gerekir."
            ),
            expected_benefit=f"'{upper_role}' ve ekip liderliği pozisyonlarına geçiş hazırlığını tamamlar.",
            priority="Orta",
            estimated_duration="3–6 ay",
            learning_resources=[
                LearningResource(name="Coursera – Project Management Foundations", url="https://www.coursera.org/professional-certificates/google-project-management", type="Sertifika Programı"),
                LearningResource(name="BTK Akademi – Proje ve Ekip Yönetimi", url="https://www.btkakademi.gov.tr/portal/catalog", type="Türkçe Kurs"),
            ],
        )
    )

    has_strong_english = any(
        "ingilizce" in fold_tr(l.language) and any(lv in fold_tr(l.level or "") for lv in ["c1", "c2", "ileri", "advanced", "fluent", "akici"])
        for l in profile.languages
    )
    if not has_strong_english:
        long_term.append(
            RoadmapItem(
                id="lt-english-global",
                title="Mesleki İngilizceyi İleri (B2+/C1) Seviyeye Taşı ve Küresel İlanlara Hazırlan",
                category="Küresel Rekabet",
                why_needed="Uzaktan (remote) uluslararası pozisyonların büyük çoğunluğu akıcı teknik ve iş İngilizcesi talep eder.",
                expected_benefit="Yerel pazarın ötesinde küresel iş ve danışmanlık fırsatlarına erişimi açar.",
                priority="Orta",
                estimated_duration="6 ay",
                learning_resources=[
                    LearningResource(name="Coursera – Business English", url="https://www.coursera.org/search?query=business+english", type="Kurs"),
                    LearningResource(name="freeCodeCamp – Technical Writing & Community", url="https://www.freecodecamp.org/news/", type="Topluluk"),
                ],
            )
        )
    else:
        long_term.append(
            RoadmapItem(
                id="lt-public-brand",
                title="Teknik İçerik, Açık Kaynak Katkısı ve Sektörel Görünürlük Oluştur",
                category="Kişisel Marka",
                why_needed="İleri İngilizce ve teknik birikim küresel ağda görünür kılındığında doğrudan teklif alma olasılığı artar.",
                expected_benefit="Kıdemli ve uzaktan uluslararası rollerde müzakere gücünü artırır.",
                priority="Düşük",
                estimated_duration="4–6 ay",
                learning_resources=[
                    LearningResource(name="GitHub Open Source Guides", url="https://opensource.guide/", type="Rehber"),
                    LearningResource(name="Kaggle Competitions", url="https://www.kaggle.com/competitions", type="Uygulama"),
                ],
            )
        )

    summary = (
        f"'{role}' hedefi için {len(short_term)} kısa vadeli (0–3 ay), {len(mid_term)} orta vadeli (3–6 ay) "
        f"ve {len(long_term)} uzun vadeli (6–12 ay) somut gelişim adımı oluşturuldu. "
        "Her adım CV analiz bulgularına ve varsa gerçek iş ilanı beceri açıklarına dayandırılmıştır."
    )

    return CareerRoadmapResult(
        target_role=role,
        summary=summary,
        short_term=short_term,
        mid_term=mid_term,
        long_term=long_term,
        generated_at=utc_now_iso(),
    )
