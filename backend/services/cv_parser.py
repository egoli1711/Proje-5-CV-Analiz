from __future__ import annotations

import json
import os
import re
from datetime import datetime
from typing import Any

import httpx

from schemas import (
    EducationItem,
    ExtractedCVProfile,
    LanguageItem,
    ProjectItem,
    WorkDurationEntry,
    WorkDurationsSummary,
    WorkExperienceItem,
)
from services.pdf_extractor import PDFExtractionResult
from services.taxonomy import (
    MANAGEMENT_SKILLS,
    SOFT_SKILLS,
    SOFTWARE_TOOLS,
    TECHNICAL_SKILLS,
    fold_tr,
    match_skills_in_text,
)

# ---------------------------------------------------------------------------
# Section Header Recognition (Turkish & English)
# ---------------------------------------------------------------------------

SECTION_PATTERNS: list[tuple[str, list[str]]] = [
    ("summary", ["ozet", "hakkimda", "profil", "kariyer ozeti", "summary", "profile", "about me", "objective", "kariyer hedefi"]),
    ("experience", ["is deneyimi", "is tecrubesi", "deneyim", "deneyimler", "tecrube", "calisma gecmisi", "mesleki deneyim", "work experience", "professional experience", "experience", "employment history"]),
    ("education", ["egitim", "egitim bilgileri", "akademik gecmis", "ogrenim", "education", "academic background"]),
    ("technical_skills", ["teknik beceriler", "teknik yetkinlikler", "beceriler", "yetkinlikler", "yetenekler", "uzmanlik alanlari", "technical skills", "skills", "core competencies", "competencies"]),
    ("tools", ["yazilim", "yazilim ve araclar", "araclar", "teknolojiler", "software", "tools", "technologies", "software tools"]),
    ("certificates", ["sertifikalar", "sertifika", "belgeler", "lisans ve sertifikalar", "egitim ve sertifikalar", "kurslar ve sertifikalar", "certifications", "certificates", "licenses"]),
    ("languages", ["yabanci diller", "diller", "dil bilgisi", "languages", "language skills"]),
    ("projects", ["projeler", "secilmis projeler", "onemli projeler", "projects", "key projects", "selected projects"]),
    ("management", ["yonetim", "yonetim becerileri", "liderlik", "yonetsel yetkinlikler", "management", "management skills", "leadership"]),
    ("soft_skills", ["kisisel beceriler", "sosyal beceriler", "kisisel ozellikler", "yumusak beceriler", "soft skills", "interpersonal skills"]),
    ("personal", ["kisisel bilgiler", "iletisim", "iletisim bilgileri", "personal information", "contact", "contact info"]),
    ("references", ["referanslar", "references"]),
]

TURKISH_MONTHS: dict[str, int] = {
    "oca": 1, "ocak": 1, "jan": 1, "january": 1,
    "sub": 2, "subat": 2, "feb": 2, "february": 2,
    "mar": 3, "mart": 3, "march": 3,
    "nis": 4, "nisan": 4, "apr": 4, "april": 4,
    "may": 5, "mayis": 5,
    "haz": 6, "haziran": 6, "jun": 6, "june": 6,
    "tem": 7, "temmuz": 7, "jul": 7, "july": 7,
    "agu": 8, "agustos": 8, "aug": 8, "august": 8,
    "eyl": 9, "eylul": 9, "sep": 9, "sept": 9, "september": 9,
    "eki": 10, "ekim": 10, "oct": 10, "october": 10,
    "kas": 11, "kasim": 11, "nov": 11, "november": 11,
    "ara": 12, "aralik": 12, "dec": 12, "december": 12,
}

PRESENT_TOKENS = {"halen", "gunumuz", "devam", "devam ediyor", "present", "current", "now", "today", "ongoing"}

TURKISH_CITIES = [
    "İstanbul", "Ankara", "İzmir", "Bursa", "Antalya", "Adana", "Konya", "Gaziantep",
    "Kocaeli", "Mersin", "Eskişehir", "Diyarbakır", "Kayseri", "Samsun", "Denizli",
    "Şanlıurfa", "Sakarya", "Trabzon", "Tekirdağ", "Muğla", "Manisa", "Balıkesir",
    "Aydın", "Hatay", "Malatya", "Erzurum", "Van", "Sivas", "Çanakkale", "Bolu",
    "Yalova", "Edirne", "Isparta", "Berlin", "Londra", "London", "Amsterdam", "Dublin",
]

PROFESSION_KEYWORDS = [
    "Kıdemli Yazılım Mühendisi", "Yazılım Mühendisi", "Yazılım Geliştirici", "Backend Developer",
    "Frontend Developer", "Full Stack Developer", "Full-Stack Developer", "Data Scientist",
    "Veri Bilimci", "Veri Bilimcisi", "Veri Analisti", "Data Analyst", "Veri Mühendisi",
    "Data Engineer", "Makine Öğrenmesi Mühendisi", "Machine Learning Engineer",
    "Yapay Zeka Mühendisi", "AI Engineer", "DevOps Mühendisi", "DevOps Engineer",
    "Bulut Mühendisi", "Cloud Engineer", "Siber Güvenlik Uzmanı", "Cybersecurity Specialist",
    "Test Otomasyon Mühendisi", "QA Engineer", "Ürün Yöneticisi", "Product Manager",
    "Proje Yöneticisi", "Project Manager", "İş Analisti", "Business Analyst",
    "UI/UX Tasarımcısı", "UI/UX Designer", "Product Designer", "Grafik Tasarımcı",
    "Dijital Pazarlama Uzmanı", "Pazarlama Müdürü", "Finansal Analist", "Financial Analyst",
    "Mali Müşavir", "Muhasebe Uzmanı", "İç Denetçi", "İnsan Kaynakları Uzmanı",
    "HR Specialist", "İşe Alım Uzmanı", "Satış Yöneticisi", "Satış Uzmanı",
    "Operasyon Yöneticisi", "Tedarik Zinciri Uzmanı", "Endüstri Mühendisi",
    "Makine Mühendisi", "Elektrik-Elektronik Mühendisi", "Gömülü Sistem Mühendisi",
    "Software Engineer", "Software Developer", "Mobil Uygulama Geliştirici",
    "İş Zekası Uzmanı", "BI Developer", "Müşteri Başarı Yöneticisi",
]

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}")
PHONE_RE = re.compile(r"(?:\+90|0090|0)?[\s\-\(\)]*(?:5\d{2}|[2-4]\d{2})[\s\-\(\)]*\d{3}[\s\-]*\d{2}[\s\-]*\d{2}")
URL_RE = re.compile(r"https?://[^\s,);]+")

DATE_TOKEN = (
    r"(?:(?:oca(?:k)?|şub(?:at)?|sub(?:at)?|mar(?:t)?|nis(?:an)?|may(?:ıs|is)?|"
    r"haz(?:iran)?|tem(?:muz)?|ağu(?:stos)?|agu(?:stos)?|eyl(?:ül|ul)?|"
    r"eki(?:m)?|kas(?:ım|im)?|ara(?:lık|lik)?|jan(?:uary)?|feb(?:ruary)?|"
    r"march|apr(?:il)?|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|"
    r"oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s*\d{4}|"
    r"(?:0?[1-9]|1[0-2])[/.\-]\d{4}|"
    r"(?:19|20)\d{2})"
)
END_TOKEN = rf"(?:{DATE_TOKEN}|halen|günümüz|gunumuz|devam(?:\s+ediyor)?|present|current|now|ongoing)"
DATE_RANGE_RE = re.compile(
    rf"({DATE_TOKEN})\s*(?:[-–—]+|\bto\b|\bile\b)\s*({END_TOKEN})",
    flags=re.IGNORECASE,
)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _detect_section_header(line: str) -> str | None:
    cleaned = line.strip()
    if not cleaned or len(cleaned) > 55:
        return None
    # Reject lines that look like full sentences or contact lines
    if "@" in cleaned or cleaned.endswith(".") or len(cleaned.split()) > 5:
        return None
    folded = fold_tr(re.sub(r"[:\-–—•|*#]+", " ", cleaned)).strip()
    if not folded:
        return None
    for section_key, aliases in SECTION_PATTERNS:
        if folded in aliases:
            return section_key
    # Check exact prefix when line is uppercase/title style with colon
    if ":" in cleaned:
        left = fold_tr(cleaned.split(":", 1)[0]).strip()
        for section_key, aliases in SECTION_PATTERNS:
            if left in aliases:
                return section_key
    return None


def _split_sections(text: str) -> dict[str, list[str]]:
    sections: dict[str, list[str]] = {"header": []}
    current = "header"
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        sec = _detect_section_header(line)
        if sec is not None:
            current = sec
            sections.setdefault(current, [])
            # Keep trailing value if "Teknik Beceriler: Python, SQL"
            if ":" in line:
                _, after = line.split(":", 1)
                if after.strip():
                    sections[current].append(after.strip())
            continue
        sections.setdefault(current, []).append(line)
    return sections


def _parse_date_token(token: str) -> tuple[int, int] | None:
    folded = fold_tr(token).replace(".", " ").strip()
    if any(p in folded for p in PRESENT_TOKENS):
        now = datetime.now()
        return now.year, now.month
    # MM/YYYY or MM-YYYY
    m = re.match(r"^(0?[1-9]|1[0-2])[/\- ]((?:19|20)\d{2})$", folded)
    if m:
        return int(m.group(2)), int(m.group(1))
    # Month name YYYY
    m2 = re.match(r"^([a-z]+)\s+((?:19|20)\d{2})$", folded)
    if m2 and m2.group(1) in TURKISH_MONTHS:
        return int(m2.group(2)), TURKISH_MONTHS[m2.group(1)]
    # Year only
    m3 = re.match(r"^((?:19|20)\d{2})$", folded)
    if m3:
        return int(m3.group(1)), 1
    return None


def _calc_months(start_str: str | None, end_str: str | None) -> tuple[int | None, bool]:
    if not start_str or not end_str:
        return None, False
    is_current = any(p in fold_tr(end_str) for p in PRESENT_TOKENS)
    s = _parse_date_token(start_str)
    e = _parse_date_token(end_str)
    if not s or not e:
        return None, is_current
    months = (e[0] - s[0]) * 12 + (e[1] - s[1])
    if months == 0:
        months = 1
    if months < 0 or months > 600:
        return None, is_current
    return months, is_current


def _strip_bullet(line: str) -> str:
    return re.sub(r"^[•·▪◦\-*–—]\s*", "", line).strip()


def _dedupe_preserve(items: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for item in items:
        clean = item.strip()
        if not clean:
            continue
        key = fold_tr(clean)
        if key not in seen:
            seen.add(key)
            out.append(clean)
    return out


# ---------------------------------------------------------------------------
# Field Extractors
# ---------------------------------------------------------------------------


def _extract_contact_and_name(header_lines: list[str], full_text: str) -> tuple[str | None, str | None, str | None, str | None]:
    email_match = EMAIL_RE.search(full_text)
    email = email_match.group(0) if email_match else None

    phone_match = PHONE_RE.search(full_text)
    phone = phone_match.group(0).strip() if phone_match else None

    location: str | None = None
    search_pool = " ".join(header_lines[:8])
    folded_pool = fold_tr(search_pool)
    for city in TURKISH_CITIES:
        if re.search(rf"(?<![a-z]){re.escape(fold_tr(city))}(?![a-z])", folded_pool):
            location = city
            break
    if not location:
        folded_head = fold_tr(full_text[:600])
        for city in TURKISH_CITIES:
            if re.search(rf"(?<![a-z]){re.escape(fold_tr(city))}(?![a-z])", folded_head):
                location = city
                break

    # Conservative full_name extraction from top header lines
    full_name: str | None = None
    bad_name_terms = {
        "cv", "ozgecmis", "özgeçmiş", "resume", "curriculum", "vitae", "profil",
        "iletisim", "email", "telefon", "adres", "turkiye", "istanbul", "ankara",
        "izmir", "linkedin", "github", "muhendis", "developer", "uzman", "analist",
        "bilimci", "yonetici", "manager", "engineer", "specialist", "scientist",
    }
    for line in header_lines[:5]:
        cleaned = line.strip()
        if not cleaned or "@" in cleaned or "http" in cleaned.lower():
            continue
        if any(ch.isdigit() for ch in cleaned):
            continue
        if "|" in cleaned or "," in cleaned:
            cleaned = re.split(r"[|,]", cleaned)[0].strip()
        words = cleaned.split()
        if 2 <= len(words) <= 4:
            folded_words = [fold_tr(w) for w in words]
            if any(fw in bad_name_terms for fw in folded_words):
                continue
            if all(re.match(r"^[A-Za-zÇĞİÖŞÜçğıöşü'\-]+$", w) for w in words):
                full_name = cleaned
                break

    return full_name, email, phone, location


def _extract_profession_and_specialization(
    header_lines: list[str],
    summary_lines: list[str],
    experience: list[WorkExperienceItem],
    technical_skills: list[str],
) -> tuple[str | None, str | None]:
    profession: str | None = None
    search_lines = header_lines[:8] + summary_lines[:4]
    joined = " \n ".join(search_lines)
    folded_joined = fold_tr(joined)

    # Sort keywords by length descending to capture more specific titles first
    for kw in sorted(PROFESSION_KEYWORDS, key=len, reverse=True):
        if fold_tr(kw) in folded_joined:
            profession = kw
            break

    if not profession and experience:
        for exp in experience:
            if exp.title:
                profession = exp.title
                break

    # Specialization derived conservatively from summary/header/top skills
    specialization: str | None = None
    spec_patterns = [
        r"(?:uzmanlık|uzmanlik|odak|specialization|specialty|focus)\s*[:\-]\s*([^\n.;]+)",
        r"(?:alanında|alaninda)\s+([^\n.,;]{5,60})",
    ]
    for pat in spec_patterns:
        m = re.search(pat, " ".join(summary_lines + header_lines[:6]), flags=re.IGNORECASE)
        if m:
            specialization = m.group(1).strip()
            break

    if not specialization:
        domain_buckets = [
            ("Doğal Dil İşleme ve Üretken Yapay Zeka", {"NLP", "LLM / Generative AI", "Deep Learning"}),
            ("Makine Öğrenmesi ve Veri Bilimi", {"Machine Learning", "Data Science", "Scikit-learn", "TensorFlow", "PyTorch"}),
            ("Bilgisayarlı Görü", {"Computer Vision", "Deep Learning"}),
            ("Backend ve Mikroservis Mimarisi", {"FastAPI", "Django", "Spring Boot", "Microservices", "REST API", "PostgreSQL"}),
            ("Frontend ve Modern Web Geliştirme", {"React", "Next.js", "Vue.js", "Angular", "TypeScript"}),
            ("Bulut ve DevOps Altyapısı", {"Docker", "Kubernetes", "AWS", "Microsoft Azure", "Google Cloud (GCP)", "Terraform", "CI/CD"}),
            ("İş Zekası ve Veri Analitiği", {"Power BI", "Tableau", "SQL", "Data Analysis"}),
            ("Finansal Analiz ve Raporlama", {"Financial Modeling", "IFRS / TFRS", "Financial Reporting", "Budgeting & Forecasting"}),
            ("Dijital Pazarlama ve Büyüme", {"SEO / SEM", "Performance Marketing", "Digital Marketing"}),
        ]
        skill_set = set(technical_skills)
        best_label = None
        best_overlap = 0
        for label, keys in domain_buckets:
            overlap = len(skill_set & keys)
            if overlap > best_overlap:
                best_overlap = overlap
                best_label = label
        if best_overlap >= 2:
            specialization = best_label

    return profession, specialization


def _parse_education(lines: list[str]) -> list[EducationItem]:
    if not lines:
        return []
    degree_re = re.compile(
        r"\b(doktora|phd|yüksek lisans|yuksek lisans|master|m\.?sc\.?|mba|lisans|bachelor|b\.?sc\.?|ön lisans|on lisans|associate)\b",
        flags=re.IGNORECASE,
    )
    inst_re = re.compile(
        r"(üniversite|universite|university|fakülte|fakulte|enstitü|enstitu|yüksekokul|college|academy|institute|lisesi)",
        flags=re.IGNORECASE,
    )

    entries: list[EducationItem] = []
    current_lines: list[str] = []

    def flush(buf: list[str]) -> None:
        if not buf:
            return
        block = " | ".join(_strip_bullet(b) for b in buf if b.strip())
        if not block:
            return
        dm = DATE_RANGE_RE.search(block)
        start_d, end_d = (dm.group(1), dm.group(2)) if dm else (None, None)
        if not dm:
            yr = re.findall(r"\b(?:19|20)\d{2}\b", block)
            if len(yr) == 1:
                end_d = yr[0]
            elif len(yr) >= 2:
                start_d, end_d = yr[0], yr[1]

        deg_m = degree_re.search(block)
        degree = deg_m.group(0).strip() if deg_m else None

        institution: str | None = None
        field_of_study: str | None = None
        for b in buf:
            clean_b = DATE_RANGE_RE.sub("", _strip_bullet(b)).strip(" -–—|,:")
            if inst_re.search(clean_b) and not institution:
                parts = [p.strip() for p in re.split(r"[|,–—]| - ", clean_b) if p.strip()]
                for p in parts:
                    if inst_re.search(p) and not institution:
                        institution = p
                    elif not field_of_study and not re.match(r"^(?:19|20)\d{2}$", p) and not degree_re.fullmatch(p):
                        if len(p) > 3:
                            field_of_study = p
            elif not field_of_study and clean_b and len(clean_b) > 3:
                if not re.match(r"^gpa|^agno|^not|^ortalama", fold_tr(clean_b)):
                    field_of_study = clean_b

        entries.append(
            EducationItem(
                institution=institution,
                degree=degree,
                field_of_study=field_of_study,
                start_date=start_d,
                end_date=end_d,
                raw_text=block,
            )
        )

    for line in lines:
        clean = _strip_bullet(line)
        starts_new = bool(current_lines) and (
            inst_re.search(clean) and not any(inst_re.search(x) for x in current_lines[-1:])
            or (DATE_RANGE_RE.search(clean) and any(DATE_RANGE_RE.search(x) for x in current_lines))
        )
        if starts_new:
            flush(current_lines)
            current_lines = [line]
        else:
            current_lines.append(line)
    flush(current_lines)
    return entries


def _parse_experience(lines: list[str]) -> list[WorkExperienceItem]:
    if not lines:
        return []
    entries: list[WorkExperienceItem] = []
    blocks: list[list[str]] = []
    current: list[str] = []

    for line in lines:
        has_date = bool(DATE_RANGE_RE.search(line))
        is_bullet = bool(re.match(r"^[•·▪◦\-*]\s+", line))
        if has_date and not is_bullet and current:
            # Start new entry when a non-bullet line with a date range appears
            blocks.append(current)
            current = [line]
        else:
            current.append(line)
    if current:
        blocks.append(current)

    for buf in blocks:
        header = buf[0]
        body_lines = [_strip_bullet(x) for x in buf[1:] if x.strip()]
        block_text = "\n".join(buf)

        dm = DATE_RANGE_RE.search(header) or DATE_RANGE_RE.search(block_text)
        start_d, end_d = (dm.group(1).strip(), dm.group(2).strip()) if dm else (None, None)
        months, is_current = _calc_months(start_d, end_d)

        header_no_date = DATE_RANGE_RE.sub("", _strip_bullet(header)).strip(" |,()–—-")
        parts = [p.strip() for p in re.split(r"\s*[|–—]\s*|\s+-\s+|(?<=\w)\s+at\s+", header_no_date) if p.strip()]
        title: str | None = parts[0] if parts else (header_no_date or None)
        company: str | None = parts[1] if len(parts) >= 2 else None
        loc: str | None = parts[2] if len(parts) >= 3 else None

        # Check if second line holds company name when header only had title
        highlights: list[str] = []
        for bl in body_lines:
            if not company and len(bl) < 60 and not bl.endswith(".") and not DATE_RANGE_RE.search(bl):
                company = bl
            else:
                highlights.append(bl)

        if not loc:
            folded_hdr = fold_tr(header)
            for city in TURKISH_CITIES:
                if fold_tr(city) in folded_hdr:
                    loc = city
                    break

        entries.append(
            WorkExperienceItem(
                title=title,
                company=company,
                location=loc,
                start_date=start_d,
                end_date=end_d,
                duration_months=months,
                is_current=is_current,
                highlights=highlights,
                raw_text=block_text,
            )
        )

    return entries


def _compute_work_durations(experience: list[WorkExperienceItem]) -> WorkDurationsSummary:
    entries: list[WorkDurationEntry] = []
    total_months = 0
    for exp in experience:
        months = exp.duration_months or 0
        if months > 0:
            total_months += months
            period = f"{exp.start_date or '?'} - {exp.end_date or '?'}"
            entries.append(
                WorkDurationEntry(
                    role=exp.title,
                    company=exp.company,
                    period=period,
                    months=months,
                    years=round(months / 12.0, 1),
                )
            )
    return WorkDurationsSummary(
        total_years=round(total_months / 12.0, 1),
        total_months=total_months,
        entries=entries,
    )


def _parse_certificates(lines: list[str]) -> list[str]:
    certs: list[str] = []
    for line in lines:
        cleaned = _strip_bullet(line)
        if not cleaned or len(cleaned) < 4:
            continue
        # Handle comma-separated only if very short
        certs.append(cleaned)
    return _dedupe_preserve(certs)


def _parse_languages(lines: list[str], full_text: str) -> list[LanguageItem]:
    lang_names = {
        "turkce": "Türkçe", "turkish": "Türkçe",
        "ingilizce": "İngilizce", "english": "İngilizce",
        "almanca": "Almanca", "german": "Almanca",
        "fransizca": "Fransızca", "french": "Fransızca",
        "ispanyolca": "İspanyolca", "spanish": "İspanyolca",
        "italyanca": "İtalyanca", "italian": "İtalyanca",
        "rusca": "Rusça", "russian": "Rusça",
        "arapca": "Arapça", "arabic": "Arapça",
        "japonca": "Japonca", "japanese": "Japonca",
        "cince": "Çince", "chinese": "Çince",
    }
    level_re = re.compile(
        r"\b(A1|A2|B1|B2|C1|C2|anadil|ana dil|native|ileri|advanced|fluent|akıcı|akici|orta|intermediate|başlangıç|baslangic|beginner|iyi|upper[\s\-]intermediate|profesyonel|professional)\b",
        flags=re.IGNORECASE,
    )
    items: list[LanguageItem] = []
    seen: set[str] = set()
    source_lines = lines if lines else [ln for ln in full_text.splitlines() if level_re.search(ln)]

    for line in source_lines:
        # Split on comma or semicolon when multiple languages share one line
        segments = re.split(r"[,;|/]+", _strip_bullet(line))
        for seg in segments:
            folded = fold_tr(seg)
            for key, label in lang_names.items():
                if re.search(rf"(?<![a-z]){re.escape(key)}(?![a-z])", folded):
                    if label in seen:
                        continue
                    lm = level_re.search(seg)
                    level = lm.group(0).strip() if lm else None
                    items.append(LanguageItem(language=label, level=level))
                    seen.add(label)
    return items


def _parse_projects(lines: list[str]) -> list[ProjectItem]:
    if not lines:
        return []
    projects: list[ProjectItem] = []
    current_name: str | None = None
    current_desc: list[str] = []

    def flush() -> None:
        nonlocal current_name, current_desc
        if not current_name:
            return
        desc = " ".join(current_desc).strip()
        joined = f"{current_name} {desc}"
        techs = _dedupe_preserve(
            match_skills_in_text(joined, TECHNICAL_SKILLS)
            + match_skills_in_text(joined, SOFTWARE_TOOLS)
        )
        url_m = URL_RE.search(joined)
        projects.append(
            ProjectItem(
                name=current_name,
                description=desc,
                technologies=techs,
                url=url_m.group(0) if url_m else None,
            )
        )
        current_name = None
        current_desc = []

    for line in lines:
        clean = _strip_bullet(line)
        if not clean:
            continue
        # "Proje Adı: Açıklama" or "Proje Adı - Açıklama" on a single line
        split_m = re.match(r"^([^:–—\-]{3,70})\s*[:–—]\s*(.{10,})$", clean)
        is_bullet = bool(re.match(r"^[•·▪◦\-*]\s+", line))
        if split_m and (is_bullet or not current_name or len(current_desc) >= 1):
            flush()
            current_name = split_m.group(1).strip()
            current_desc = [split_m.group(2).strip()]
        elif is_bullet and current_name and len(clean) > 65:
            current_desc.append(clean)
        elif not is_bullet and len(clean) < 75 and not clean.endswith("."):
            flush()
            current_name = clean
        else:
            if not current_name:
                current_name = clean[:60].strip()
            current_desc.append(clean)

    flush()
    return projects


def _optional_llm_refine(raw_text: str, profile: ExtractedCVProfile) -> ExtractedCVProfile:
    """Optional server-side LLM enrichment for missing fields only (never fabricates)."""
    openai_key = os.getenv("OPENAI_API_KEY")
    if not openai_key:
        return profile
    try:
        prompt = (
            "Aşağıdaki CV metninden YALNIZCA metinde açıkça geçen bilgileri çıkar. "
            "Metinde olmayan hiçbir bilgiyi tahmin etme veya uydurma; bulamadıkların için null veya [] döndür. "
            "JSON anahtarları: full_name, profession, specialization, location.\n\n"
            f"CV METNİ:\n{raw_text[:5000]}"
        )
        with httpx.Client(timeout=12.0) as client:
            resp = client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {openai_key}"},
                json={
                    "model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
                    "temperature": 0.0,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": "Türkçe CV ayrıştırıcı. Sadece JSON döndür."},
                        {"role": "user", "content": prompt},
                    ],
                },
            )
            if resp.status_code != 200:
                return profile
            data = json.loads(resp.json()["choices"][0]["message"]["content"])
            for field in ("full_name", "profession", "specialization", "location"):
                if not getattr(profile, field) and isinstance(data.get(field), str) and data[field].strip():
                    setattr(profile, field, data[field].strip())
    except Exception:
        return profile
    return profile


def _compute_confidence_and_missing(
    profile: ExtractedCVProfile,
) -> tuple[dict[str, float], list[str], list[str]]:
    confidence: dict[str, float] = {}
    missing: list[str] = []
    uncertain: list[str] = []

    def score_str(field: str, val: str | None, strong_conf: float = 0.85, weak_conf: float = 0.55) -> None:
        if not val:
            confidence[field] = 0.0
            missing.append(field)
        elif len(val.strip()) < 3:
            confidence[field] = weak_conf
            uncertain.append(field)
        else:
            confidence[field] = strong_conf

    def score_list(field: str, val: list[Any], min_strong: int = 2) -> None:
        if not val:
            confidence[field] = 0.0
            missing.append(field)
        elif len(val) < min_strong:
            confidence[field] = 0.65
            uncertain.append(field)
        else:
            confidence[field] = 0.9

    score_str("full_name", profile.full_name, 0.82)
    score_str("profession", profile.profession, 0.82)
    score_str("specialization", profile.specialization, 0.70)
    score_list("education", profile.education, 1)
    score_list("work_experience", profile.work_experience, 1)
    if profile.work_durations.total_months > 0:
        confidence["work_durations"] = 0.85 if profile.work_durations.entries else 0.5
    else:
        confidence["work_durations"] = 0.0
        missing.append("work_durations")
    score_list("technical_skills", profile.technical_skills, 2)
    score_list("software_tools", profile.software_tools, 2)
    score_list("certificates", profile.certificates, 1)
    score_list("languages", profile.languages, 1)
    score_list("projects", profile.projects, 1)
    score_list("management_skills", profile.management_skills, 1)
    score_list("soft_skills", profile.soft_skills, 1)

    return confidence, missing, uncertain


def parse_cv_text(extraction: PDFExtractionResult) -> ExtractedCVProfile:
    """Parse extracted CV text into all 13 structured fields without fabricating data."""
    raw_text = (extraction.text or "").strip()
    sections = _split_sections(raw_text)

    header_lines = sections.get("header", []) + sections.get("personal", [])
    summary_lines = sections.get("summary", [])
    exp_lines = sections.get("experience", [])
    edu_lines = sections.get("education", [])
    cert_lines = sections.get("certificates", [])
    lang_lines = sections.get("languages", [])
    proj_lines = sections.get("projects", [])
    mgmt_lines = sections.get("management", [])
    soft_lines = sections.get("soft_skills", [])

    full_name, email, phone, location = _extract_contact_and_name(header_lines, raw_text)
    education = _parse_education(edu_lines)
    experience = _parse_experience(exp_lines)
    work_durations = _compute_work_durations(experience)

    technical_skills = _dedupe_preserve(match_skills_in_text(raw_text, TECHNICAL_SKILLS))
    software_tools = _dedupe_preserve(match_skills_in_text(raw_text, SOFTWARE_TOOLS))
    certificates = _parse_certificates(cert_lines)
    languages = _parse_languages(lang_lines, raw_text)
    projects = _parse_projects(proj_lines)
    management_skills = _dedupe_preserve(
        match_skills_in_text(" ".join(mgmt_lines) + "\n" + raw_text, MANAGEMENT_SKILLS)
    )
    soft_skills = _dedupe_preserve(
        match_skills_in_text(" ".join(soft_lines) + "\n" + raw_text, SOFT_SKILLS)
    )

    profession, specialization = _extract_profession_and_specialization(
        header_lines, summary_lines, experience, technical_skills
    )

    profile = ExtractedCVProfile(
        full_name=full_name,
        profession=profession,
        specialization=specialization,
        education=education,
        work_experience=experience,
        work_durations=work_durations,
        technical_skills=technical_skills,
        software_tools=software_tools,
        certificates=certificates,
        languages=languages,
        projects=projects,
        management_skills=management_skills,
        soft_skills=soft_skills,
        extraction_method=extraction.extraction_method,
        ocr_used=extraction.ocr_used,
        ocr_available=extraction.ocr_available,
        ocr_note=extraction.ocr_note,
        page_count=extraction.page_count,
        char_count=extraction.char_count,
        raw_text=raw_text,
        raw_text_preview=raw_text[:1000],
        contact_email=email,
        contact_phone=phone,
        location=location,
    )

    if any(not getattr(profile, f) for f in ("full_name", "profession", "specialization")):
        profile = _optional_llm_refine(raw_text, profile)

    confidence, missing, uncertain = _compute_confidence_and_missing(profile)
    profile.field_confidence = confidence
    profile.missing_fields = missing
    profile.uncertain_fields = uncertain
    return profile
