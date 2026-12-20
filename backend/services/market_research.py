from __future__ import annotations

import hashlib
import html
import os
import re
from collections import Counter
from datetime import datetime, timezone
from typing import Literal
from urllib.parse import quote_plus

import httpx

from schemas import (
    DemandedSkillStat,
    DistributionPoint,
    JobListingItem,
    MarketResearchResult,
    OfficialBoardLink,
    SourceQueryStatus,
    utc_now_iso,
)
from services.taxonomy import (
    SOFTWARE_TOOLS,
    TECHNICAL_SKILLS,
    fold_tr,
    match_skills_in_text,
    translate_profession_query,
)

USER_AGENT = "CVIntelligenceBot/1.0 (+https://localhost; compliant-public-api-client)"
REQUEST_TIMEOUT = 10.0

CERT_PATTERNS = [
    "AWS Certified", "Azure", "GCP", "Google Cloud", "PMP", "Scrum", "PSM",
    "CFA", "CPA", "SMMM", "CISSP", "CEH", "CompTIA", "ISO 27001", "ITIL", "Six Sigma",
]

EDU_PATTERNS = [
    (r"\b(phd|doctorate|doktora)\b", "Doktora"),
    (r"\b(master|m\.?sc\.?|mba|yüksek lisans|yuksek lisans)\b", "Yüksek Lisans / Lisans"),
    (r"\b(bachelor|b\.?sc\.?|b\.?a\.?|undergraduate|lisans|degree)\b", "Lisans"),
    (r"\b(associate|ön lisans|on lisans)\b", "Ön Lisans"),
]


def _strip_html(raw: str) -> str:
    if not raw:
        return ""
    cleaned = re.sub(r"<[^>]+>", " ", raw)
    cleaned = html.unescape(cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def _parse_posted_at(val: str | int | None) -> tuple[str | None, int | None, bool]:
    if val is None or val == "":
        return None, None, False
    dt: datetime | None = None
    try:
        if isinstance(val, (int, float)):
            # Unix timestamp (seconds or ms)
            ts = val / 1000.0 if val > 1e11 else float(val)
            dt = datetime.fromtimestamp(ts, tz=timezone.utc)
        else:
            s = str(val).strip()
            if s.endswith("Z"):
                s = s[:-1] + "+00:00"
            dt = datetime.fromisoformat(s)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
    except Exception:
        return str(val)[:32], None, False

    now = datetime.now(timezone.utc)
    days_ago = max(0, (now - dt).days)
    return dt.date().isoformat(), days_ago, days_ago <= 60


def _detect_work_mode(text: str, remote_flag: bool | None = None) -> Literal["Uzaktan", "Hibrit", "Ofis", "Belirtilmemiş"]:
    if remote_flag is True:
        return "Uzaktan"
    f = fold_tr(text)
    if any(k in f for k in ["hybrid", "hibrit"]):
        return "Hibrit"
    if any(k in f for k in ["remote", "uzaktan", "work from home", "wfh", "anywhere"]):
        return "Uzaktan"
    if any(k in f for k in ["on-site", "onsite", "in-office", "ofisten", "ofis"]):
        return "Ofis"
    return "Belirtilmemiş"


def _extract_experience_req(text: str) -> str | None:
    m = re.search(r"(\d{1,2})\s*(?:\+|[-–]\s*\d{1,2})?\s*(?:years?|yıl|yil)(?:\s+of)?\s+(?:experience|deneyim)", text, flags=re.IGNORECASE)
    if m:
        return m.group(0).strip()
    return None


def _extract_education_req(text: str) -> str | None:
    for pat, label in EDU_PATTERNS:
        if re.search(pat, text, flags=re.IGNORECASE):
            return label
    return None


def _extract_cert_expectations(text: str) -> list[str]:
    found = []
    f = fold_tr(text)
    for cert in CERT_PATTERNS:
        if fold_tr(cert) in f:
            found.append(cert)
    return found[:5]


def _make_id(source: str, url: str, title: str) -> str:
    return hashlib.sha1(f"{source}|{url}|{title}".encode("utf-8", errors="ignore")).hexdigest()[:12]


def _relevance_score(listing: JobListingItem, desc: str, query_tokens: list[str], extra_skills: list[str]) -> int:
    title_f = fold_tr(listing.title)
    body_f = fold_tr(desc[:1500])
    score = 0
    for tok in query_tokens:
        if not tok or len(tok) < 2:
            continue
        if tok in title_f:
            score += 5
        elif tok in body_f:
            score += 2
    for sk in extra_skills:
        sf = fold_tr(sk)
        if sf and (sf in title_f or sf in body_f):
            score += 1
    return score


def build_official_board_links(query: str, location: str = "Türkiye") -> list[OfficialBoardLink]:
    q = quote_plus(query.strip() or "Yazılım Mühendisi")
    loc = quote_plus(location.strip() or "Türkiye")
    return [
        OfficialBoardLink(
            name="LinkedIn Jobs",
            url=f"https://www.linkedin.com/jobs/search/?keywords={q}&location={loc}",
            region="Global / Türkiye",
            note="Güncel kurumsal ilanlar ve ağ eşleşmeleri için arama bağlantısı.",
        ),
        OfficialBoardLink(
            name="Indeed",
            url=f"https://tr.indeed.com/jobs?q={q}&l={loc}",
            region="Türkiye / Global",
            note="Ülke ve şehir bazlı doğrudan iş ilanı taraması.",
        ),
        OfficialBoardLink(
            name="Glassdoor",
            url=f"https://www.glassdoor.com/Job/jobs.htm?sc.keyword={q}",
            region="Global",
            note="Maaş aralıkları, şirket değerlendirmeleri ve açık pozisyonlar.",
        ),
        OfficialBoardLink(
            name="Kariyer.net",
            url=f"https://www.kariyer.net/is-ilanlari?kw={q}",
            region="Türkiye",
            note="Türkiye'deki yerel şirket ve kurumsal ilanlar.",
        ),
        OfficialBoardLink(
            name="Eleman.net",
            url=f"https://www.eleman.net/is-ilanlari?arama={q}",
            region="Türkiye",
            note="Geniş sektör yelpazesinde Türkiye içi ilanlar.",
        ),
        OfficialBoardLink(
            name="İşin Olsun",
            url=f"https://isinolsun.com/is-ilanlari?search={q}",
            region="Türkiye",
            note="Hızlı başvuru ve şehir bazlı güncel ilanlar.",
        ),
        OfficialBoardLink(
            name="İŞKUR",
            url="https://esube.iskur.gov.tr/Istihdam/AcikIsIlanAra.aspx",
            region="Türkiye (Resmi)",
            note="Türkiye İş Kurumu resmi açık iş ilanları portalı.",
        ),
        OfficialBoardLink(
            name="TÜİK İşgücü İstatistikleri",
            url="https://data.tuik.gov.tr/Kategori/GetKategori?p=istihdam-issizlik-ve-ucret-108",
            region="Türkiye (Resmi)",
            note="Resmi istihdam, işsizlik ve ücret istatistikleri.",
        ),
    ]


def _fetch_remotive(client: httpx.Client, eng_query: str) -> tuple[list[tuple[JobListingItem, str]], SourceQueryStatus]:
    url = f"https://remotive.com/api/remote-jobs?search={quote_plus(eng_query)}&limit=20"
    try:
        resp = client.get(url)
        if resp.status_code != 200:
            return [], SourceQueryStatus(name="Remotive Public API", status="error", count=0, url=url, note=f"HTTP {resp.status_code}")
        jobs = resp.json().get("jobs", []) or []
        out: list[tuple[JobListingItem, str]] = []
        for job in jobs[:25]:
            title = str(job.get("title") or "").strip()
            company = str(job.get("company_name") or "").strip()
            jurl = str(job.get("url") or "").strip()
            if not title or not jurl:
                continue
            desc = _strip_html(str(job.get("description") or ""))
            skills = list(dict.fromkeys(
                match_skills_in_text(f"{title} {desc} {' '.join(job.get('tags') or [])}", TECHNICAL_SKILLS)
                + match_skills_in_text(f"{title} {desc}", SOFTWARE_TOOLS)
            ))
            posted_at, days_ago, is_recent = _parse_posted_at(job.get("publication_date"))
            city = str(job.get("candidate_required_location") or "Uzaktan / Global").strip() or "Uzaktan / Global"
            item = JobListingItem(
                id=_make_id("remotive", jurl, title),
                title=title,
                company=company or "Belirtilmemiş",
                city=city,
                work_mode="Uzaktan",
                required_experience=_extract_experience_req(desc),
                required_skills=skills,
                education_requirement=_extract_education_req(desc),
                certificate_expectations=_extract_cert_expectations(desc),
                posted_at=posted_at,
                days_ago=days_ago,
                is_recent=is_recent,
                source="Remotive",
                url=jurl,
            )
            out.append((item, desc))
        return out, SourceQueryStatus(
            name="Remotive Public API",
            status="ok" if out else "empty",
            count=len(out),
            url=url,
            note=f"{len(out)} ham ilan alındı." if out else "Sorgu için sonuç dönmedi.",
        )
    except Exception as exc:
        return [], SourceQueryStatus(name="Remotive Public API", status="error", count=0, url=url, note=str(exc)[:180])


def _fetch_arbeitnow(client: httpx.Client, eng_query: str) -> tuple[list[tuple[JobListingItem, str]], SourceQueryStatus]:
    url = "https://www.arbeitnow.com/api/job-board-api"
    try:
        resp = client.get(url)
        if resp.status_code != 200:
            return [], SourceQueryStatus(name="Arbeitnow Public API", status="error", count=0, url=url, note=f"HTTP {resp.status_code}")
        jobs = resp.json().get("data", []) or []
        tokens = [t for t in fold_tr(eng_query).split() if len(t) >= 2]
        out: list[tuple[JobListingItem, str]] = []
        for job in jobs:
            title = str(job.get("title") or "").strip()
            company = str(job.get("company_name") or "").strip()
            jurl = str(job.get("url") or "").strip()
            desc = _strip_html(str(job.get("description") or ""))
            if not title or not jurl:
                continue
            blob = fold_tr(f"{title} {desc} {' '.join(job.get('tags') or [])}")
            if tokens and not any(t in blob for t in tokens):
                continue
            skills = list(dict.fromkeys(
                match_skills_in_text(f"{title} {desc}", TECHNICAL_SKILLS)
                + match_skills_in_text(f"{title} {desc}", SOFTWARE_TOOLS)
            ))
            posted_at, days_ago, is_recent = _parse_posted_at(job.get("created_at"))
            item = JobListingItem(
                id=_make_id("arbeitnow", jurl, title),
                title=title,
                company=company or "Belirtilmemiş",
                city=str(job.get("location") or "Belirtilmemiş").strip() or "Belirtilmemiş",
                work_mode=_detect_work_mode(f"{title} {desc}", remote_flag=bool(job.get("remote"))),
                required_experience=_extract_experience_req(desc),
                required_skills=skills,
                education_requirement=_extract_education_req(desc),
                certificate_expectations=_extract_cert_expectations(desc),
                posted_at=posted_at,
                days_ago=days_ago,
                is_recent=is_recent,
                source="Arbeitnow",
                url=jurl,
            )
            out.append((item, desc))
            if len(out) >= 25:
                break
        return out, SourceQueryStatus(
            name="Arbeitnow Public API",
            status="ok" if out else "empty",
            count=len(out),
            url=url,
            note=f"{len(out)} eşleşen ilan bulundu." if out else "Sorguyla eşleşen ilan bulunamadı.",
        )
    except Exception as exc:
        return [], SourceQueryStatus(name="Arbeitnow Public API", status="error", count=0, url=url, note=str(exc)[:180])


def _fetch_themuse(client: httpx.Client, muse_category: str) -> tuple[list[tuple[JobListingItem, str]], SourceQueryStatus]:
    url = f"https://www.themuse.com/api/public/jobs?category={quote_plus(muse_category)}&page=1"
    try:
        resp = client.get(url)
        if resp.status_code != 200:
            return [], SourceQueryStatus(name="The Muse Public API", status="error", count=0, url=url, note=f"HTTP {resp.status_code}")
        jobs = resp.json().get("results", []) or []
        out: list[tuple[JobListingItem, str]] = []
        for job in jobs[:25]:
            title = str(job.get("name") or "").strip()
            comp = job.get("company") or {}
            company = str(comp.get("name") or "").strip() if isinstance(comp, dict) else ""
            refs = job.get("refs") or {}
            jurl = str(refs.get("landing_page") or "").strip() if isinstance(refs, dict) else ""
            if not title or not jurl:
                continue
            desc = _strip_html(str(job.get("contents") or ""))
            locs = [loc.get("name", "") for loc in (job.get("locations") or []) if isinstance(loc, dict)]
            city = ", ".join(x for x in locs if x) or "Belirtilmemiş"
            skills = list(dict.fromkeys(
                match_skills_in_text(f"{title} {desc}", TECHNICAL_SKILLS)
                + match_skills_in_text(f"{title} {desc}", SOFTWARE_TOOLS)
            ))
            posted_at, days_ago, is_recent = _parse_posted_at(job.get("publication_date"))
            item = JobListingItem(
                id=_make_id("themuse", jurl, title),
                title=title,
                company=company or "Belirtilmemiş",
                city=city,
                work_mode=_detect_work_mode(f"{city} {desc}"),
                required_experience=_extract_experience_req(desc),
                required_skills=skills,
                education_requirement=_extract_education_req(desc),
                certificate_expectations=_extract_cert_expectations(desc),
                posted_at=posted_at,
                days_ago=days_ago,
                is_recent=is_recent,
                source="The Muse",
                url=jurl,
            )
            out.append((item, desc))
        return out, SourceQueryStatus(
            name="The Muse Public API",
            status="ok" if out else "empty",
            count=len(out),
            url=url,
            note=f"{len(out)} ham ilan alındı." if out else "Kategori için ilan dönmedi.",
        )
    except Exception as exc:
        return [], SourceQueryStatus(name="The Muse Public API", status="error", count=0, url=url, note=str(exc)[:180])


def _fetch_optional_keyed_apis(
    client: httpx.Client, eng_query: str, location: str
) -> tuple[list[tuple[JobListingItem, str]], list[SourceQueryStatus]]:
    extra_items: list[tuple[JobListingItem, str]] = []
    statuses: list[SourceQueryStatus] = []

    # Adzuna
    adz_id = os.getenv("ADZUNA_APP_ID")
    adz_key = os.getenv("ADZUNA_APP_KEY")
    if adz_id and adz_key:
        country = os.getenv("ADZUNA_COUNTRY", "gb")
        url = (
            f"https://api.adzuna.com/v1/api/jobs/{country}/search/1"
            f"?app_id={quote_plus(adz_id)}&app_key={quote_plus(adz_key)}"
            f"&results_per_page=15&what={quote_plus(eng_query)}"
        )
        try:
            resp = client.get(url)
            if resp.status_code == 200:
                results = resp.json().get("results", []) or []
                cnt = 0
                for j in results:
                    title = str(j.get("title") or "").strip()
                    jurl = str(j.get("redirect_url") or "").strip()
                    if not title or not jurl:
                        continue
                    desc = _strip_html(str(j.get("description") or ""))
                    comp = (j.get("company") or {}).get("display_name") or "Belirtilmemiş"
                    loc_name = (j.get("location") or {}).get("display_name") or location
                    posted_at, days_ago, is_recent = _parse_posted_at(j.get("created"))
                    skills = list(dict.fromkeys(
                        match_skills_in_text(f"{title} {desc}", TECHNICAL_SKILLS)
                        + match_skills_in_text(f"{title} {desc}", SOFTWARE_TOOLS)
                    ))
                    extra_items.append((
                        JobListingItem(
                            id=_make_id("adzuna", jurl, title),
                            title=title,
                            company=comp,
                            city=loc_name,
                            work_mode=_detect_work_mode(f"{title} {desc}"),
                            required_experience=_extract_experience_req(desc),
                            required_skills=skills,
                            education_requirement=_extract_education_req(desc),
                            certificate_expectations=_extract_cert_expectations(desc),
                            posted_at=posted_at,
                            days_ago=days_ago,
                            is_recent=is_recent,
                            source="Adzuna",
                            url=jurl,
                        ),
                        desc,
                    ))
                    cnt += 1
                statuses.append(SourceQueryStatus(name="Adzuna API", status="ok" if cnt else "empty", count=cnt, note=f"{cnt} ilan alındı."))
            else:
                statuses.append(SourceQueryStatus(name="Adzuna API", status="error", count=0, note=f"HTTP {resp.status_code}"))
        except Exception as exc:
            statuses.append(SourceQueryStatus(name="Adzuna API", status="error", count=0, note=str(exc)[:180]))

    # JSearch (RapidAPI)
    jsearch_key = os.getenv("JSEARCH_API_KEY")
    if jsearch_key:
        url = f"https://jsearch.p.rapidapi.com/search?query={quote_plus(eng_query + ' ' + location)}&num_pages=1"
        try:
            resp = client.get(
                url,
                headers={"X-RapidAPI-Key": jsearch_key, "X-RapidAPI-Host": "jsearch.p.rapidapi.com"},
            )
            if resp.status_code == 200:
                results = resp.json().get("data", []) or []
                cnt = 0
                for j in results[:20]:
                    title = str(j.get("job_title") or "").strip()
                    jurl = str(j.get("job_apply_link") or j.get("job_google_link") or "").strip()
                    if not title or not jurl:
                        continue
                    desc = _strip_html(str(j.get("job_description") or ""))
                    city = ", ".join(x for x in [j.get("job_city"), j.get("job_country")] if x) or "Belirtilmemiş"
                    posted_at, days_ago, is_recent = _parse_posted_at(j.get("job_posted_at_datetime_utc"))
                    skills = list(dict.fromkeys(
                        match_skills_in_text(f"{title} {desc}", TECHNICAL_SKILLS)
                        + match_skills_in_text(f"{title} {desc}", SOFTWARE_TOOLS)
                    ))
                    extra_items.append((
                        JobListingItem(
                            id=_make_id("jsearch", jurl, title),
                            title=title,
                            company=str(j.get("employer_name") or "Belirtilmemiş"),
                            city=city,
                            work_mode=_detect_work_mode(desc, remote_flag=bool(j.get("job_is_remote"))),
                            required_experience=_extract_experience_req(desc),
                            required_skills=skills,
                            education_requirement=_extract_education_req(desc),
                            certificate_expectations=_extract_cert_expectations(desc),
                            posted_at=posted_at,
                            days_ago=days_ago,
                            is_recent=is_recent,
                            source="JSearch",
                            url=jurl,
                        ),
                        desc,
                    ))
                    cnt += 1
                statuses.append(SourceQueryStatus(name="JSearch API", status="ok" if cnt else "empty", count=cnt, note=f"{cnt} ilan alındı."))
            else:
                statuses.append(SourceQueryStatus(name="JSearch API", status="error", count=0, note=f"HTTP {resp.status_code}"))
        except Exception as exc:
            statuses.append(SourceQueryStatus(name="JSearch API", status="error", count=0, note=str(exc)[:180]))

    # Jooble
    jooble_key = os.getenv("JOOBLE_API_KEY")
    if jooble_key:
        url = f"https://jooble.org/api/{jooble_key}"
        try:
            resp = client.post(url, json={"keywords": eng_query, "location": location})
            if resp.status_code == 200:
                results = resp.json().get("jobs", []) or []
                cnt = 0
                for j in results[:20]:
                    title = str(j.get("title") or "").strip()
                    jurl = str(j.get("link") or "").strip()
                    if not title or not jurl:
                        continue
                    desc = _strip_html(str(j.get("snippet") or ""))
                    posted_at, days_ago, is_recent = _parse_posted_at(j.get("updated"))
                    skills = list(dict.fromkeys(
                        match_skills_in_text(f"{title} {desc}", TECHNICAL_SKILLS)
                        + match_skills_in_text(f"{title} {desc}", SOFTWARE_TOOLS)
                    ))
                    extra_items.append((
                        JobListingItem(
                            id=_make_id("jooble", jurl, title),
                            title=title,
                            company=str(j.get("company") or "Belirtilmemiş"),
                            city=str(j.get("location") or location),
                            work_mode=_detect_work_mode(f"{title} {desc}"),
                            required_experience=_extract_experience_req(desc),
                            required_skills=skills,
                            education_requirement=_extract_education_req(desc),
                            certificate_expectations=_extract_cert_expectations(desc),
                            posted_at=posted_at,
                            days_ago=days_ago,
                            is_recent=is_recent,
                            source="Jooble",
                            url=jurl,
                        ),
                        desc,
                    ))
                    cnt += 1
                statuses.append(SourceQueryStatus(name="Jooble API", status="ok" if cnt else "empty", count=cnt, note=f"{cnt} ilan alındı."))
            else:
                statuses.append(SourceQueryStatus(name="Jooble API", status="error", count=0, note=f"HTTP {resp.status_code}"))
        except Exception as exc:
            statuses.append(SourceQueryStatus(name="Jooble API", status="error", count=0, note=str(exc)[:180]))

    return extra_items, statuses


def conduct_market_research(
    query: str,
    location: str = "Türkiye",
    skills: list[str] | None = None,
    max_listings: int = 25,
) -> MarketResearchResult:
    """Query live public job APIs compliantly; NEVER fabricate synthetic job listings."""
    clean_query = (query or "").strip() or "Yazılım Geliştirici"
    eng_query, muse_cat = translate_profession_query(clean_query)
    query_tokens = list(dict.fromkeys(fold_tr(clean_query).split() + fold_tr(eng_query).split()))

    raw_items: list[tuple[JobListingItem, str]] = []
    sources: list[SourceQueryStatus] = []

    headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
    with httpx.Client(timeout=REQUEST_TIMEOUT, headers=headers, follow_redirects=True) as client:
        for items, status in (
            _fetch_remotive(client, eng_query),
            _fetch_arbeitnow(client, eng_query),
            _fetch_themuse(client, muse_cat),
        ):
            raw_items.extend(items)
            sources.append(status)

        opt_items, opt_statuses = _fetch_optional_keyed_apis(client, eng_query, location)
        raw_items.extend(opt_items)
        sources.extend(opt_statuses)

    # Deduplicate by URL and rank by relevance
    seen_urls: set[str] = set()
    scored: list[tuple[int, JobListingItem]] = []
    for item, desc in raw_items:
        norm_url = item.url.split("?")[0].rstrip("/").lower()
        if norm_url in seen_urls:
            continue
        seen_urls.add(norm_url)
        rel = _relevance_score(item, desc, query_tokens, skills or [])
        if rel > 0:
            scored.append((rel, item))

    # Strict: keep only relevant matched listings (never pad with unrelated or fake items)
    scored.sort(key=lambda pair: (pair[0], 1 if pair[1].is_recent else 0), reverse=True)
    listings = [pair[1] for pair in scored[:max_listings]]

    # Skill frequency statistics from real retrieved listings only
    skill_counter: Counter[str] = Counter()
    source_counter: Counter[str] = Counter()
    mode_counter: Counter[str] = Counter()
    for item in listings:
        for sk in set(item.required_skills):
            skill_counter[sk] += 1
        source_counter[item.source] += 1
        mode_counter[item.work_mode] += 1

    total_n = len(listings)
    top_skills = [
        DemandedSkillStat(
            skill=sk,
            frequency_count=cnt,
            frequency_pct=round((cnt / total_n) * 100.0, 1) if total_n else 0.0,
        )
        for sk, cnt in skill_counter.most_common(15)
    ]

    demand_dist = [DistributionPoint(name=k, value=v) for k, v in source_counter.most_common()]
    mode_dist = [DistributionPoint(name=k, value=v) for k, v in mode_counter.most_common()]

    if total_n == 0:
        sufficiency: Literal["sufficient", "limited", "unavailable"] = "unavailable"
        sufficiency_note = (
            f"'{clean_query}' sorgusu için canlı halka açık iş ilanı API'lerinden eşleşen ilan alınamadı "
            "(ağ kısıtı, kaynak yanıtı boş veya arama terimiyle eşleşme yok). "
            "Doğruluk ilkesi gereği sentetik/sahte ilan üretilmemiştir; lütfen aşağıdaki resmi iş platformu bağlantılarını kullanın."
        )
    elif total_n < 3:
        sufficiency = "limited"
        sufficiency_note = (
            f"'{clean_query}' için yalnızca {total_n} gerçek eşleşen ilan bulundu (örneklem sınırlı). "
            "İstatistikler yalnızca bu sınırlı canlı verilere dayanmaktadır."
        )
    else:
        sufficiency = "sufficient"
        recent_count = sum(1 for x in listings if x.is_recent)
        sufficiency_note = (
            f"'{clean_query}' (uluslararası arama eşdeğeri: '{eng_query}') için {len(sources)} kaynaktan "
            f"toplam {total_n} gerçek eşleşen ilan derlendi ({recent_count} ilan son 60 gün içinde yayınlanmıştır). "
            "Türkiye yerel ilanları için resmi LinkedIn/Kariyer.net/İŞKUR bağlantıları ayrıca sunulmuştur."
        )

    return MarketResearchResult(
        query=clean_query,
        location=location,
        fetched_at=utc_now_iso(),
        sources_queried=sources,
        data_sufficiency=sufficiency,
        sufficiency_note=sufficiency_note,
        listings=listings,
        top_demanded_skills=top_skills,
        demand_distribution=demand_dist,
        work_mode_distribution=mode_dist,
        official_board_links=build_official_board_links(clean_query, location),
    )
