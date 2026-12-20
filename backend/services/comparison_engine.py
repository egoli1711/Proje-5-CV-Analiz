from __future__ import annotations

from typing import Literal

from schemas import (
    ExtractedCVProfile,
    MarketResearchResult,
    MissingSkillItem,
    SkillComparisonResult,
)
from services.taxonomy import canonicalize_skill, fold_tr


def compare_cv_with_market(
    profile: ExtractedCVProfile,
    market: MarketResearchResult,
) -> SkillComparisonResult:
    """Compare CV skills with real market demanded skills using synonym normalization."""
    raw_cv_skills = (
        list(profile.technical_skills)
        + list(profile.software_tools)
        + list(profile.management_skills)
    )
    cv_canon_map: dict[str, str] = {}
    for sk in raw_cv_skills:
        canon = canonicalize_skill(sk)
        cv_canon_map[fold_tr(canon)] = canon

    existing_skills = list(cv_canon_map.values())

    if market.data_sufficiency == "unavailable" or not market.top_demanded_skills:
        return SkillComparisonResult(
            existing_skills=existing_skills,
            market_demanded_skills=[],
            missing_skills=[],
            advantage_skills=existing_skills[:10],
            priority_learning_topics=[],
            match_score=0,
            evidence_map={sk: "CV profilinde tespit edildi (piyasa karşılaştırma verisi yok)." for sk in existing_skills[:15]},
            comparison_note=(
                "Canlı iş ilanı verisi alınamadığı için (data_sufficiency='unavailable') "
                "piyasa ile beceri eşleşme oranı hesaplanamamıştır. Mevcut CV yetkinlikleri listelenmiştir."
            ),
        )

    market_canon_stats: dict[str, tuple[str, int, float]] = {}
    for stat in market.top_demanded_skills:
        canon = canonicalize_skill(stat.skill)
        key = fold_tr(canon)
        if key in market_canon_stats:
            prev_label, prev_cnt, prev_pct = market_canon_stats[key]
            market_canon_stats[key] = (prev_label, max(prev_cnt, stat.frequency_count), max(prev_pct, stat.frequency_pct))
        else:
            market_canon_stats[key] = (canon, stat.frequency_count, stat.frequency_pct)

    market_demanded_skills = [val[0] for val in market_canon_stats.values()]
    missing_skills: list[MissingSkillItem] = []
    evidence_map: dict[str, str] = {}

    matched_weight = 0.0
    total_weight = 0.0
    matched_skills: list[str] = []

    for key, (label, cnt, pct) in market_canon_stats.items():
        weight = max(1.0, pct)
        total_weight += weight
        if key in cv_canon_map:
            matched_weight += weight
            matched_skills.append(label)
            evidence_map[label] = f"CV'de '{cv_canon_map[key]}' olarak mevcut; {cnt} ilanda (%{pct:.1f}) talep ediliyor."
        else:
            priority: Literal["Yüksek", "Orta", "Düşük"]
            if pct >= 40.0 or cnt >= max(3, int(len(market.listings) * 0.4)):
                priority = "Yüksek"
            elif pct >= 20.0:
                priority = "Orta"
            else:
                priority = "Düşük"
            missing_skills.append(
                MissingSkillItem(
                    skill=label,
                    priority=priority,
                    frequency_pct=round(pct, 1),
                    demand_count=cnt,
                )
            )
            evidence_map[label] = f"CV'de eşleşme yok; {cnt} ilanda (%{pct:.1f}) talep ediliyor (öncelik: {priority})."

    # Sort missing skills by frequency descending
    missing_skills.sort(key=lambda m: (m.frequency_pct, m.demand_count), reverse=True)

    # Skills candidate has beyond the top demanded set (differentiators)
    advantage_skills = [label for key, label in cv_canon_map.items() if key not in market_canon_stats]
    for adv in advantage_skills[:10]:
        evidence_map[adv] = "CV'de mevcut; en sık aranan temel ilan becerilerine ek farklılaştırıcı yetkinlik."

    match_score = int(round((matched_weight / total_weight) * 100.0)) if total_weight > 0 else 0
    match_score = max(0, min(100, match_score))

    priority_topics = [
        f"{m.skill} (ilanların %{m.frequency_pct:.0f}'inde talep ediliyor)"
        for m in missing_skills[:6]
    ]

    note = (
        f"Eşanlamlı beceri normalizasyonu ile {len(market_demanded_skills)} piyasa becerisinden "
        f"{len(matched_skills)} tanesi CV'de eşleşti (ağırlıklı uyum skoru: %{match_score}). "
        f"Veri yeterliliği: {market.data_sufficiency} ({len(market.listings)} gerçek ilan)."
    )

    return SkillComparisonResult(
        existing_skills=existing_skills,
        market_demanded_skills=market_demanded_skills,
        missing_skills=missing_skills,
        advantage_skills=advantage_skills,
        priority_learning_topics=priority_topics,
        match_score=match_score,
        evidence_map=evidence_map,
        comparison_note=note,
    )
