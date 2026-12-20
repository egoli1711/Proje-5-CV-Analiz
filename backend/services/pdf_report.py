from __future__ import annotations

import html
import io
import os
from datetime import datetime

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib import font_manager
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm, mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    HRFlowable,
    Image,
    KeepTogether,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from schemas import ReportRequest

# ---------------------------------------------------------------------------
# Corporate Palette
# ---------------------------------------------------------------------------

NAVY = colors.HexColor("#0B1F3A")
BLUE = colors.HexColor("#1E6FFF")
LIGHT_GRAY = colors.HexColor("#F5F7FA")
MID_GRAY = colors.HexColor("#CBD5E1")
DARK_TEXT = colors.HexColor("#1E293B")
MUTED_TEXT = colors.HexColor("#64748B")
WHITE = colors.HexColor("#FFFFFF")
ACCENT_YELLOW = colors.HexColor("#FFC93C")
SUCCESS_GREEN = colors.HexColor("#15803D")
WARN_AMBER = colors.HexColor("#B45309")
DANGER_RED = colors.HexColor("#B91C1C")

HEX_NAVY = "#0B1F3A"
HEX_BLUE = "#1E6FFF"
HEX_YELLOW = "#FFC93C"
HEX_LIGHT = "#F5F7FA"
HEX_MUTED = "#64748B"

PAGE_W, PAGE_H = A4
MARGIN_X = 1.7 * cm
CONTENT_W = PAGE_W - 2 * MARGIN_X


# ---------------------------------------------------------------------------
# Unicode Font Registration (Turkish-Safe)
# ---------------------------------------------------------------------------

_FONT_REG_NAME = "CorpTR"
_FONT_BOLD_NAME = "CorpTR-Bold"
_FONT_ITALIC_NAME = "CorpTR-Italic"
_FONTS_REGISTERED = False
_MPL_FONT_PATH: str | None = None


def _ensure_unicode_fonts() -> tuple[str, str]:
    global _FONTS_REGISTERED, _MPL_FONT_PATH
    if _FONTS_REGISTERED:
        return _FONT_REG_NAME, _FONT_BOLD_NAME

    candidates = [
        (r"C:\Windows\Fonts\arial.ttf", r"C:\Windows\Fonts\arialbd.ttf", r"C:\Windows\Fonts\ariali.ttf"),
        (r"C:\Windows\Fonts\segoeui.ttf", r"C:\Windows\Fonts\segoeuib.ttf", r"C:\Windows\Fonts\segoeuii.ttf"),
        (r"C:\Windows\Fonts\calibri.ttf", r"C:\Windows\Fonts\calibrib.ttf", r"C:\Windows\Fonts\calibrii.ttf"),
        ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf"),
    ]
    reg_path = bold_path = italic_path = None
    for r, b, it in candidates:
        if os.path.exists(r):
            reg_path = r
            bold_path = b if os.path.exists(b) else r
            italic_path = it if os.path.exists(it) else r
            break

    if reg_path is None:
        # Last resort: Matplotlib bundled DejaVuSans
        mpl_dir = os.path.join(os.path.dirname(matplotlib.__file__), "mpl-data", "fonts", "ttf")
        r = os.path.join(mpl_dir, "DejaVuSans.ttf")
        b = os.path.join(mpl_dir, "DejaVuSans-Bold.ttf")
        if os.path.exists(r):
            reg_path = r
            bold_path = b if os.path.exists(b) else r
            italic_path = r

    if reg_path:
        pdfmetrics.registerFont(TTFont(_FONT_REG_NAME, reg_path))
        pdfmetrics.registerFont(TTFont(_FONT_BOLD_NAME, bold_path or reg_path))
        pdfmetrics.registerFont(TTFont(_FONT_ITALIC_NAME, italic_path or reg_path))
        pdfmetrics.registerFontFamily(
            _FONT_REG_NAME,
            normal=_FONT_REG_NAME,
            bold=_FONT_BOLD_NAME,
            italic=_FONT_ITALIC_NAME,
            boldItalic=_FONT_BOLD_NAME,
        )
        _MPL_FONT_PATH = reg_path
        try:
            font_manager.fontManager.addfont(reg_path)
            prop = font_manager.FontProperties(fname=reg_path)
            plt.rcParams["font.family"] = prop.get_name()
        except Exception:
            pass
    else:  # pragma: no cover
        return "Helvetica", "Helvetica-Bold"

    _FONTS_REGISTERED = True
    return _FONT_REG_NAME, _FONT_BOLD_NAME


def _esc(val: object) -> str:
    if val is None:
        return ""
    return html.escape(str(val), quote=False)


# ---------------------------------------------------------------------------
# Running Header / Footer Canvas ("Sayfa X / Y")
# ---------------------------------------------------------------------------


class NumberedCanvas(canvas.Canvas):
    def __init__(self, *args, report_title: str = "CV INTELLIGENCE", report_date: str = "", **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states: list[dict] = []
        self._report_title = report_title
        self._report_date = report_date

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        total_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self._draw_chrome(total_pages)
            super().showPage()
        super().save()

    def _draw_chrome(self, total_pages: int) -> None:
        page_num = self._pageNumber
        if page_num == 1:
            return
        font_reg, font_bold = _ensure_unicode_fonts()

        # Header
        self.saveState()
        self.setStrokeColor(BLUE)
        self.setLineWidth(1.2)
        self.line(MARGIN_X, PAGE_H - 1.35 * cm, PAGE_W - MARGIN_X, PAGE_H - 1.35 * cm)
        self.setFont(font_bold, 8)
        self.setFillColor(NAVY)
        self.drawString(MARGIN_X, PAGE_H - 1.15 * cm, "CV INTELLIGENCE")
        self.setFont(font_reg, 7.5)
        self.setFillColor(MUTED_TEXT)
        self.drawRightString(PAGE_W - MARGIN_X, PAGE_H - 1.15 * cm, self._report_title[:70])

        # Footer
        self.setStrokeColor(MID_GRAY)
        self.setLineWidth(0.6)
        self.line(MARGIN_X, 1.25 * cm, PAGE_W - MARGIN_X, 1.25 * cm)
        self.setFont(font_reg, 7.5)
        self.setFillColor(MUTED_TEXT)
        self.drawString(MARGIN_X, 0.85 * cm, f"Rapor Tarihi: {self._report_date}  |  Gizli Kişisel Kariyer Raporu")
        self.setFont(font_bold, 8)
        self.setFillColor(NAVY)
        self.drawRightString(PAGE_W - MARGIN_X, 0.85 * cm, f"Sayfa {page_num} / {total_pages}")
        self.restoreState()


# ---------------------------------------------------------------------------
# Matplotlib Charts (High-DPI PNG in memory)
# ---------------------------------------------------------------------------


def _fig_to_image(fig: plt.Figure, width_cm: float, height_cm: float) -> Image:
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=180, bbox_inches="tight", facecolor="white")
    plt.close(fig)
    buf.seek(0)
    return Image(buf, width=width_cm * cm, height=height_cm * cm)


def _chart_competency_bars(req: ReportRequest) -> Image:
    pc = req.analysis.professional_competency
    labels = [
        "Mesleki Yeterlilik",
        "Teknik Bilgi",
        "Deneyim Seviyesi",
        "Uzmanlık Derinliği",
        "Sektörel Bilgi",
        "Proje Deneyimi",
    ]
    values = [
        pc.mesleki_yeterlilik.score,
        pc.teknik_bilgi.score,
        pc.deneyim_seviyesi.score,
        pc.uzmanlik_derinligi.score,
        pc.sektorel_bilgi.score,
        pc.proje_deneyimi.score,
    ]
    fig, ax = plt.subplots(figsize=(7.2, 3.2))
    y_pos = np.arange(len(labels))
    bar_colors = [HEX_BLUE if v >= 70 else (HEX_YELLOW if v >= 50 else "#DC2626") for v in values]
    bars = ax.barh(y_pos, values, color=bar_colors, height=0.58, edgecolor="none")
    ax.set_yticks(y_pos)
    ax.set_yticklabels(labels, fontsize=8.5, color=HEX_NAVY)
    ax.invert_yaxis()
    ax.set_xlim(0, 108)
    ax.set_xlabel("Puan (0–100)", fontsize=8, color=HEX_MUTED)
    ax.set_title("Mesleki Yetkinlik Boyutları", fontsize=10, fontweight="bold", color=HEX_NAVY, pad=10)
    ax.grid(axis="x", linestyle="--", alpha=0.35, color="#94A3B8")
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.spines["left"].set_color("#CBD5E1")
    ax.spines["bottom"].set_color("#CBD5E1")
    for bar, v in zip(bars, values):
        ax.text(v + 2, bar.get_y() + bar.get_height() / 2, f"{v}/100", va="center", fontsize=8, fontweight="bold", color=HEX_NAVY)
    return _fig_to_image(fig, 16.2, 7.0)


def _chart_radar_overall(req: ReportRequest) -> Image:
    ov = req.analysis.overall_scores
    labels = ["Kariyer\nUyumu", "CV\nKalitesi", "Teknik\nYetkinlik", "Piyasa\nRekabeti", "Büyüme\nPotansiyeli"]
    vals = [ov.career_fit, ov.cv_quality, ov.technical_competency, ov.market_competitiveness, ov.growth_potential]
    angles = np.linspace(0, 2 * np.pi, len(labels), endpoint=False).tolist()
    vals_closed = vals + vals[:1]
    angles_closed = angles + angles[:1]

    fig, ax = plt.subplots(figsize=(4.6, 3.8), subplot_kw=dict(polar=True))
    ax.set_theta_offset(np.pi / 2)
    ax.set_theta_direction(-1)
    ax.plot(angles_closed, vals_closed, color=HEX_BLUE, linewidth=2.2)
    ax.fill(angles_closed, vals_closed, color=HEX_BLUE, alpha=0.22)
    ax.set_xticks(angles)
    ax.set_xticklabels(labels, fontsize=8, color=HEX_NAVY)
    ax.set_ylim(0, 100)
    ax.set_yticks([25, 50, 75, 100])
    ax.set_yticklabels(["25", "50", "75", "100"], fontsize=6.5, color=HEX_MUTED)
    ax.set_title("Genel Profil Radarı", fontsize=9.5, fontweight="bold", color=HEX_NAVY, pad=14)
    return _fig_to_image(fig, 9.5, 7.6)


def _chart_market_demand(req: ReportRequest) -> Image | None:
    mr = req.market_research
    if not mr or not mr.top_demanded_skills:
        return None
    top = mr.top_demanded_skills[:10]
    labels = [s.skill for s in top]
    pcts = [s.frequency_pct for s in top]

    fig, ax = plt.subplots(figsize=(7.2, 3.5))
    y_pos = np.arange(len(labels))
    bars = ax.barh(y_pos, pcts, color=HEX_NAVY, height=0.6)
    ax.set_yticks(y_pos)
    ax.set_yticklabels(labels, fontsize=8.2, color=HEX_NAVY)
    ax.invert_yaxis()
    ax.set_xlim(0, max(105, max(pcts) + 15))
    ax.set_xlabel("İlanlarda Geçme Oranı (%)", fontsize=8, color=HEX_MUTED)
    ax.set_title(f"En Çok Talep Edilen Beceriler (n={len(mr.listings)} gerçek ilan)", fontsize=10, fontweight="bold", color=HEX_NAVY, pad=10)
    ax.grid(axis="x", linestyle="--", alpha=0.35, color="#94A3B8")
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    for bar, p in zip(bars, pcts):
        ax.text(p + 1.5, bar.get_y() + bar.get_height() / 2, f"%{p:.1f}", va="center", fontsize=7.8, fontweight="bold", color=HEX_BLUE)
    return _fig_to_image(fig, 16.0, 7.5)


def _chart_skill_gap(req: ReportRequest) -> Image | None:
    comp = req.comparison
    mr = req.market_research
    if not comp or not mr or not mr.top_demanded_skills:
        return None
    existing_norm = {s.lower() for s in comp.existing_skills}
    sample = mr.top_demanded_skills[:10]
    labels = [s.skill for s in sample]
    market_vals = [s.frequency_pct for s in sample]
    cv_vals = [100.0 if s.skill.lower() in existing_norm else 0.0 for s in sample]

    fig, ax = plt.subplots(figsize=(7.4, 3.6))
    x = np.arange(len(labels))
    w = 0.36
    ax.bar(x - w / 2, market_vals, width=w, label="Piyasa Talebi (%)", color=HEX_NAVY)
    ax.bar(x + w / 2, cv_vals, width=w, label="CV'de Var mı? (100=Var)", color=HEX_YELLOW)
    ax.set_xticks(x)
    ax.set_xticklabels(labels, rotation=28, ha="right", fontsize=7.6, color=HEX_NAVY)
    ax.set_ylim(0, 118)
    ax.set_ylabel("Oran / Durum", fontsize=8, color=HEX_MUTED)
    ax.set_title("CV Becerileri vs. Piyasa Talebi Karşılaştırması", fontsize=10, fontweight="bold", color=HEX_NAVY, pad=10)
    ax.legend(fontsize=7.8, frameon=False, loc="upper right")
    ax.grid(axis="y", linestyle="--", alpha=0.35, color="#94A3B8")
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    return _fig_to_image(fig, 16.4, 7.8)


# ---------------------------------------------------------------------------
# Style & Component Helpers
# ---------------------------------------------------------------------------


def _build_styles() -> dict[str, ParagraphStyle]:
    font_reg, font_bold = _ensure_unicode_fonts()
    base = getSampleStyleSheet()
    return {
        "cover_brand": ParagraphStyle("cover_brand", parent=base["Normal"], fontName=font_bold, fontSize=12, textColor=ACCENT_YELLOW, letterSpacing=2, spaceAfter=10),
        "cover_title": ParagraphStyle("cover_title", parent=base["Title"], fontName=font_bold, fontSize=26, leading=32, textColor=WHITE, alignment=TA_LEFT, spaceAfter=10),
        "cover_sub": ParagraphStyle("cover_sub", parent=base["Normal"], fontName=font_reg, fontSize=13, leading=18, textColor=colors.HexColor("#DCE7F5"), spaceAfter=16),
        "h1": ParagraphStyle("h1", parent=base["Heading1"], fontName=font_bold, fontSize=14, leading=18, textColor=NAVY, spaceBefore=14, spaceAfter=6),
        "h2": ParagraphStyle("h2", parent=base["Heading2"], fontName=font_bold, fontSize=10.5, leading=14, textColor=BLUE, spaceBefore=9, spaceAfter=4),
        "body": ParagraphStyle("body", parent=base["Normal"], fontName=font_reg, fontSize=9.2, leading=13.5, textColor=DARK_TEXT, alignment=TA_JUSTIFY, spaceAfter=5),
        "body_left": ParagraphStyle("body_left", parent=base["Normal"], fontName=font_reg, fontSize=9, leading=13, textColor=DARK_TEXT, alignment=TA_LEFT, spaceAfter=3),
        "bullet": ParagraphStyle("bullet", parent=base["Normal"], fontName=font_reg, fontSize=9, leading=13, textColor=DARK_TEXT, leftIndent=12, spaceAfter=2.5),
        "small": ParagraphStyle("small", parent=base["Normal"], fontName=font_reg, fontSize=7.8, leading=11, textColor=MUTED_TEXT, spaceAfter=3),
        "table_hdr": ParagraphStyle("table_hdr", parent=base["Normal"], fontName=font_bold, fontSize=8.2, leading=10.5, textColor=WHITE, alignment=TA_LEFT),
        "table_cell": ParagraphStyle("table_cell", parent=base["Normal"], fontName=font_reg, fontSize=8, leading=10.8, textColor=DARK_TEXT, alignment=TA_LEFT),
        "table_cell_bold": ParagraphStyle("table_cell_bold", parent=base["Normal"], fontName=font_bold, fontSize=8, leading=10.8, textColor=NAVY, alignment=TA_LEFT),
        "kpi_val": ParagraphStyle("kpi_val", parent=base["Normal"], fontName=font_bold, fontSize=18, leading=22, textColor=NAVY, alignment=TA_CENTER),
        "kpi_lbl": ParagraphStyle("kpi_lbl", parent=base["Normal"], fontName=font_reg, fontSize=7.6, leading=10, textColor=MUTED_TEXT, alignment=TA_CENTER),
        "callout": ParagraphStyle("callout", parent=base["Normal"], fontName=font_reg, fontSize=8.8, leading=12.5, textColor=NAVY, spaceAfter=2),
    }


def _section_heading(num: int, title: str, styles: dict[str, ParagraphStyle]) -> list:
    return [
        Paragraph(f"<font color='{HEX_BLUE}'>{num:02d}.</font>  {_esc(title)}", styles["h1"]),
        HRFlowable(width="100%", thickness=1.2, color=BLUE, spaceBefore=0, spaceAfter=7),
    ]


def _callout_box(text: str, styles: dict[str, ParagraphStyle], bg=LIGHT_GRAY, border=BLUE) -> Table:
    tbl = Table([[Paragraph(_esc(text), styles["callout"])]], colWidths=[CONTENT_W])
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), bg),
                ("LINEBEFORE", (0, 0), (0, -1), 3.5, border),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
            ]
        )
    )
    return tbl


def _styled_table(headers: list[str], rows: list[list[str]], col_widths: list[float], styles: dict[str, ParagraphStyle]) -> Table:
    data = [[Paragraph(_esc(h), styles["table_hdr"]) for h in headers]]
    for row in rows:
        data.append([Paragraph(c if c.startswith("<") else _esc(c), styles["table_cell"]) for c in row])
    tbl = Table(data, colWidths=col_widths, repeatRows=1)
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [WHITE, LIGHT_GRAY]),
                ("GRID", (0, 0), (-1, -1), 0.35, MID_GRAY),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    return tbl


def _kpi_row(items: list[tuple[str, str]], styles: dict[str, ParagraphStyle]) -> Table:
    col_w = CONTENT_W / len(items)
    vals = [Paragraph(_esc(v), styles["kpi_val"]) for v, _ in items]
    lbls = [Paragraph(_esc(lbl), styles["kpi_lbl"]) for _, lbl in items]
    tbl = Table([vals, lbls], colWidths=[col_w] * len(items))
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), LIGHT_GRAY),
                ("BOX", (0, 0), (-1, -1), 0.6, MID_GRAY),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, WHITE),
                ("LINEABOVE", (0, 0), (-1, 0), 2.5, BLUE),
                ("TOPPADDING", (0, 0), (-1, 0), 8),
                ("BOTTOMPADDING", (0, 0), (-1, 0), 1),
                ("TOPPADDING", (0, 1), (-1, 1), 1),
                ("BOTTOMPADDING", (0, 1), (-1, 1), 7),
            ]
        )
    )
    return tbl


# ---------------------------------------------------------------------------
# Main PDF Report Builder (16 Required Sections)
# ---------------------------------------------------------------------------


def generate_corporate_pdf_report(req: ReportRequest) -> bytes:
    """Build a corporate Turkish A4 PDF report with all 16 required sections."""
    _ensure_unicode_fonts()
    styles = _build_styles()
    profile = req.profile
    analysis = req.analysis
    market = req.market_research
    comp = req.comparison
    roadmap = req.roadmap

    try:
        dt = datetime.fromisoformat(req.generated_at.replace("Z", "+00:00"))
        date_str = dt.strftime("%d.%m.%Y %H:%M")
    except Exception:
        date_str = datetime.now().strftime("%d.%m.%Y %H:%M")

    candidate_name = profile.full_name or "Aday Profili"
    role_title = profile.profession or "Mesleki Profil Analizi"
    report_title = req.report_title or f"Kariyer ve CV İstihbarat Raporu – {candidate_name}"

    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=MARGIN_X,
        rightMargin=MARGIN_X,
        topMargin=1.8 * cm,
        bottomMargin=1.7 * cm,
        title=report_title,
        author="CV INTELLIGENCE",
        subject="Kurumsal CV ve Kariyer Analiz Raporu",
    )

    story: list = []

    # ------------------------------------------------------------------
    # SECTION 1: Kapak Sayfası
    # ------------------------------------------------------------------
    cover_banner = Table(
        [
            [Paragraph("CV INTELLIGENCE  •  KARİYER ANALİZ PLATFORMU", styles["cover_brand"])],
            [Paragraph(_esc("Kapsamlı CV Değerlendirme ve Kariyer İstihbarat Raporu"), styles["cover_title"])],
            [Paragraph(_esc(f"{candidate_name}  —  {role_title}"), styles["cover_sub"])],
        ],
        colWidths=[CONTENT_W],
    )
    cover_banner.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), NAVY),
                ("TOPPADDING", (0, 0), (0, 0), 38),
                ("LEFTPADDING", (0, 0), (-1, -1), 24),
                ("RIGHTPADDING", (0, 0), (-1, -1), 24),
                ("BOTTOMPADDING", (0, -1), (-1, -1), 36),
                ("LINEBELOW", (0, -1), (-1, -1), 5, ACCENT_YELLOW),
            ]
        )
    )
    story.append(Spacer(1, 1.5 * cm))
    story.append(cover_banner)
    story.append(Spacer(1, 1.2 * cm))

    meta_rows = [
        ["Aday Adı Soyadı", candidate_name],
        ["Meslek / Unvan", role_title],
        ["Uzmanlık Alanı", profile.specialization or "Belirtilmemiş"],
        ["Tahmini Deneyim Seviyesi", f"{analysis.experience_level} ({profile.work_durations.total_years} yıl)"],
        ["Analiz Modu / Model", f"{analysis.analysis_mode} ({analysis.model_used})"],
        ["Piyasa Veri Durumu", market.data_sufficiency if market else "Araştırma yapılmadı"],
        ["Rapor Üretim Tarihi", date_str],
    ]
    story.append(_styled_table(["Rapor Künyesi", "Değer"], meta_rows, [6.2 * cm, CONTENT_W - 6.2 * cm], styles))
    story.append(Spacer(1, 1.2 * cm))

    ov = analysis.overall_scores
    story.append(
        _kpi_row(
            [
                (f"{ov.career_fit}/100", "Kariyer Uyumu"),
                (f"{ov.cv_quality}/100", "CV Kalitesi"),
                (f"{analysis.ats_score}/100", "ATS Uyumu"),
                (f"{ov.technical_competency}/100", "Teknik Yetkinlik"),
                (f"{ov.growth_potential}/100", "Büyüme Potansiyeli"),
            ],
            styles,
        )
    )
    story.append(Spacer(1, 1.2 * cm))
    story.append(
        _callout_box(
            "Doğruluk ve Şeffaflık İlkesi: Bu rapor yalnızca yüklenen CV belgesinden çıkarılabilen kanıtlara ve "
            "canlı olarak erişilebilen halka açık iş ilanı verilerine dayanmaktadır. Doğrulanamayan hiçbir bilgi, "
            "sertifika, derece veya sentetik iş ilanı üretilmemiştir.",
            styles,
            bg=colors.HexColor("#EFF6FF"),
            border=BLUE,
        )
    )
    story.append(PageBreak())

    # ------------------------------------------------------------------
    # SECTION 2: İçindekiler ve Yönetici Özeti
    # ------------------------------------------------------------------
    story.extend(_section_heading(2, "İçindekiler ve Yönetici Özeti", styles))
    toc_items = [
        ("01. Kapak Sayfası", "09. Rakip Aday Profilleri ve Karşılaştırmalı Değerlendirme"),
        ("02. İçindekiler ve Yönetici Özeti", "10. İş İlanları ve Uygun Pozisyonlar"),
        ("03. CV Genel Değerlendirmesi", "11. Beceri Açığı Analizi"),
        ("04. Mesleki Profil Analizi", "12. Kariyer Fırsatları"),
        ("05. Güçlü Yönler", "13. Eğitim ve Sertifika Önerileri"),
        ("06. Geliştirilmesi Gereken Yönler", "14. Kısa / Orta / Uzun Vadeli Gelişim Planı"),
        ("07. Teknik Beceri Analizi", "15. Sonuç ve Kişisel Öneriler"),
        ("08. İş Piyasası Araştırması", "16. Araştırma Kaynakları, Tarihler ve Metodoloji"),
    ]
    story.append(_styled_table(["Bölüm (I)", "Bölüm (II)"], [[a, b] for a, b in toc_items], [CONTENT_W / 2, CONTENT_W / 2], styles))
    story.append(Spacer(1, 0.5 * cm))
    story.append(Paragraph("Yönetici Özeti", styles["h2"]))
    story.append(Paragraph(_esc(analysis.executive_summary), styles["body"]))
    story.append(Spacer(1, 0.3 * cm))

    # Radar chart centered
    radar_img = _chart_radar_overall(req)
    radar_tbl = Table([[radar_img]], colWidths=[CONTENT_W])
    radar_tbl.setStyle(TableStyle([("ALIGN", (0, 0), (-1, -1), "CENTER")]))
    story.append(radar_tbl)

    if analysis.evidence_warnings:
        story.append(Spacer(1, 0.25 * cm))
        story.append(Paragraph("Veri Kalitesi ve Kanıt Uyarıları", styles["h2"]))
        for w in analysis.evidence_warnings:
            story.append(Paragraph(f"• {_esc(w)}", styles["bullet"]))

    # ------------------------------------------------------------------
    # SECTION 3: CV Genel Değerlendirmesi
    # ------------------------------------------------------------------
    story.append(PageBreak())
    story.extend(_section_heading(3, "CV Genel Değerlendirmesi", styles))
    q = analysis.cv_quality
    q_rows = [
        ["Düzen ve Okunabilirlik", f"{q.duzen.score}/100", q.duzen.status, q.duzen.note],
        ["İçerik Bütünlüğü", f"{q.icerik_butunlugu.score}/100", q.icerik_butunlugu.status, q.icerik_butunlugu.note],
        ["Dil ve Anlatım", f"{q.dil_ve_anlatim.score}/100", q.dil_ve_anlatim.status, q.dil_ve_anlatim.note],
        ["ATS Uyumluluğu", f"{q.ats_uyumlulugu.score}/100", q.ats_uyumlulugu.status, q.ats_uyumlulugu.note],
        ["Anahtar Kelime Kullanımı", f"{q.anahtar_kelime_kullanimi.score}/100", q.anahtar_kelime_kullanimi.status, q.anahtar_kelime_kullanimi.note],
        ["Ölçülebilir Başarı İfadeleri", f"{q.olculebilir_basari_ifadeleri.score}/100", q.olculebilir_basari_ifadeleri.status, q.olculebilir_basari_ifadeleri.note],
        ["Eksik Bölümler", f"{q.eksik_bolumler.score}/100", q.eksik_bolumler.status, q.eksik_bolumler.note],
    ]
    story.append(_styled_table(["Değerlendirme Kriteri", "Puan", "Durum", "Açıklama"], q_rows, [4.2 * cm, 1.8 * cm, 2.5 * cm, CONTENT_W - 8.5 * cm], styles))
    story.append(Spacer(1, 0.3 * cm))
    story.append(
        Paragraph(
            f"Belge Bilgisi: {profile.page_count} sayfa, {profile.char_count} karakter, okuma yöntemi: "
            f"<b>{_esc(profile.extraction_method)}</b> (OCR kullanıldı mı: {'Evet' if profile.ocr_used else 'Hayır'}).",
            styles["small"],
        )
    )

    # ------------------------------------------------------------------
    # SECTION 4: Mesleki Profil Analizi (13 Structured Fields)
    # ------------------------------------------------------------------
    story.extend(_section_heading(4, "Mesleki Profil Analizi", styles))
    story.append(Paragraph("Çıkarılan Temel Profil Bilgileri", styles["h2"]))
    prof_rows = [
        ["Ad Soyad", profile.full_name or "Tespit edilemedi"],
        ["Meslek / Unvan", profile.profession or "Tespit edilemedi"],
        ["Uzmanlık Alanı", profile.specialization or "Tespit edilemedi"],
        ["İletişim / Lokasyon", " | ".join(x for x in [profile.contact_email, profile.contact_phone, profile.location] if x) or "Belirtilmemiş"],
        ["Toplam Deneyim Süresi", f"{profile.work_durations.total_years} yıl ({profile.work_durations.total_months} ay)"],
        ["Yabancı Diller", ", ".join(f"{l.language} ({l.level or 'belirsiz'})" for l in profile.languages) or "Belirtilmemiş"],
        ["Sertifikalar", ", ".join(profile.certificates) if profile.certificates else "Bulunamadı"],
        ["Yönetim Becerileri", ", ".join(profile.management_skills) if profile.management_skills else "Belirtilmemiş"],
        ["Sosyal / Kişisel Beceriler", ", ".join(profile.soft_skills) if profile.soft_skills else "Belirtilmemiş"],
    ]
    story.append(_styled_table(["Alan", "Değer"], prof_rows, [5.0 * cm, CONTENT_W - 5.0 * cm], styles))

    if profile.work_experience:
        story.append(Paragraph("İş Deneyimi Kayıtları", styles["h2"]))
        exp_rows = [
            [
                e.title or "—",
                e.company or "—",
                f"{e.start_date or '?'} - {e.end_date or '?'}",
                f"{round((e.duration_months or 0)/12, 1)} yıl" if e.duration_months else "—",
            ]
            for e in profile.work_experience[:8]
        ]
        story.append(_styled_table(["Pozisyon", "Şirket", "Tarih Aralığı", "Süre"], exp_rows, [5.5 * cm, 5.2 * cm, 4.3 * cm, CONTENT_W - 15.0 * cm], styles))

    if profile.education:
        story.append(Paragraph("Eğitim Geçmişi", styles["h2"]))
        edu_rows = [
            [ed.institution or ed.raw_text[:60], ed.degree or "—", ed.field_of_study or "—", f"{ed.start_date or ''} - {ed.end_date or ''}".strip(" -") or "—"]
            for ed in profile.education[:6]
        ]
        story.append(_styled_table(["Kurum", "Derece", "Bölüm", "Tarih"], edu_rows, [6.2 * cm, 2.8 * cm, 5.0 * cm, CONTENT_W - 14.0 * cm], styles))

    # ------------------------------------------------------------------
    # SECTION 5: Güçlü Yönler
    # ------------------------------------------------------------------
    story.append(PageBreak())
    story.extend(_section_heading(5, "Güçlü Yönler", styles))
    for item in analysis.strengths:
        ev_str = "; ".join(item.evidence[:4]) if item.evidence else "Doğrudan metin gözlemi"
        story.append(
            KeepTogether(
                [
                    Paragraph(f"<b>{_esc(item.title)}</b>  <font color='{HEX_BLUE}'>[Etki: {_esc(item.impact)}]</font>", styles["body_left"]),
                    Paragraph(_esc(item.detail), styles["body"]),
                    Paragraph(f"<i>Kanıt:</i> {_esc(ev_str)}", styles["small"]),
                    Spacer(1, 0.18 * cm),
                ]
            )
        )

    # ------------------------------------------------------------------
    # SECTION 6: Geliştirilmesi Gereken Yönler & Risk Özeti
    # ------------------------------------------------------------------
    story.extend(_section_heading(6, "Geliştirilmesi Gereken Yönler ve Risk Analizi", styles))
    imp_rows = [
        [it.title, it.priority, it.detail, "; ".join(it.evidence[:2]) or "—"]
        for it in analysis.improvements
    ]
    story.append(_styled_table(["Gelişim Alanı", "Öncelik", "Öneri", "Kanıt"], imp_rows, [4.0 * cm, 1.9 * cm, 7.2 * cm, CONTENT_W - 13.1 * cm], styles))

    story.append(Paragraph("Risk Değerlendirmesi", styles["h2"]))
    risk_rows = [
        [r.category, r.level, r.description, r.mitigation]
        for r in analysis.risk_analysis
    ]
    story.append(_styled_table(["Risk Kategorisi", "Düzey", "Açıklama", "Azaltma Önerisi"], risk_rows, [3.8 * cm, 1.6 * cm, 5.8 * cm, CONTENT_W - 11.2 * cm], styles))

    # ------------------------------------------------------------------
    # SECTION 7: Teknik Beceri Analizi (+ Matplotlib chart)
    # ------------------------------------------------------------------
    story.append(PageBreak())
    story.extend(_section_heading(7, "Teknik Beceri Analizi", styles))
    story.append(_chart_competency_bars(req))
    story.append(Spacer(1, 0.35 * cm))
    skill_rows = [
        ["Teknik Beceriler", ", ".join(profile.technical_skills) if profile.technical_skills else "Tespit edilemedi"],
        ["Yazılım ve Araçlar", ", ".join(profile.software_tools) if profile.software_tools else "Tespit edilemedi"],
        ["Projeler", "; ".join(f"{p.name} ({', '.join(p.technologies[:4])})" if p.technologies else p.name for p in profile.projects) if profile.projects else "Tespit edilemedi"],
    ]
    story.append(_styled_table(["Kategori", "CV'de Doğrulanan Yetkinlikler"], skill_rows, [4.2 * cm, CONTENT_W - 4.2 * cm], styles))

    pc = analysis.professional_competency
    comp_rows = [
        ["Mesleki Yeterlilik", f"{pc.mesleki_yeterlilik.score}/100", pc.mesleki_yeterlilik.assessment],
        ["Teknik Bilgi", f"{pc.teknik_bilgi.score}/100", pc.teknik_bilgi.assessment],
        ["Deneyim Seviyesi", f"{pc.deneyim_seviyesi.score}/100", pc.deneyim_seviyesi.assessment],
        ["Uzmanlık Derinliği", f"{pc.uzmanlik_derinligi.score}/100", pc.uzmanlik_derinligi.assessment],
        ["Sektörel Bilgi", f"{pc.sektorel_bilgi.score}/100", pc.sektorel_bilgi.assessment],
        ["Proje Deneyimi", f"{pc.proje_deneyimi.score}/100", pc.proje_deneyimi.assessment],
    ]
    story.append(Spacer(1, 0.3 * cm))
    story.append(_styled_table(["Yetkinlik Boyutu", "Puan", "Kanıta Dayalı Değerlendirme"], comp_rows, [4.0 * cm, 2.0 * cm, CONTENT_W - 6.0 * cm], styles))

    # ------------------------------------------------------------------
    # SECTION 8: İş Piyasası Araştırması
    # ------------------------------------------------------------------
    story.append(PageBreak())
    story.extend(_section_heading(8, "İş Piyasası Araştırması", styles))
    if market:
        story.append(_callout_box(market.sufficiency_note, styles, bg=LIGHT_GRAY, border=BLUE if market.data_sufficiency == "sufficient" else WARN_AMBER))
        story.append(Spacer(1, 0.25 * cm))
        src_rows = [
            [s.name, s.status, str(s.count), s.note]
            for s in market.sources_queried
        ]
        story.append(_styled_table(["Kaynak", "Durum", "İlan", "Açıklama"], src_rows, [4.8 * cm, 1.8 * cm, 1.4 * cm, CONTENT_W - 8.0 * cm], styles))
        demand_chart = _chart_market_demand(req)
        if demand_chart:
            story.append(Spacer(1, 0.35 * cm))
            story.append(demand_chart)
    else:
        story.append(_callout_box("Bu rapor oluşturulurken canlı iş piyasası araştırması verisi sağlanmamıştır.", styles, border=WARN_AMBER))

    # ------------------------------------------------------------------
    # SECTION 9: Rakip Aday Profilleri ve Karşılaştırmalı Değerlendirme
    # ------------------------------------------------------------------
    story.extend(_section_heading(9, "Rakip Aday Profilleri ve Karşılaştırmalı Piyasa Değerlendirmesi", styles))
    story.append(
        _callout_box(
            "Metodolojik Not: Aşağıdaki karşılaştırma, bireysel gizli aday verileri yerine kamuya açık pozisyon "
            "gereksinimleri ve sektörel seviye beklentilerinden türetilen genel referans aralıklarını (benchmark varsayımları) "
            "adayın gerçek CV metrikleriyle kıyaslar.",
            styles,
            bg=colors.HexColor("#FEFCE8"),
            border=ACCENT_YELLOW,
        )
    )
    story.append(Spacer(1, 0.25 * cm))
    bench_rows = [
        ["Deneyim Seviyesi", f"{analysis.experience_level} ({profile.work_durations.total_years} yıl)", "Orta seviye roller için tipik olarak 2–5 yıl, kıdemli roller için 5+ yıl"],
        ["Teknik Beceri Çeşitliliği", f"{len(profile.technical_skills)} teknik + {len(profile.software_tools)} araç", "Hedef ilanlarda genellikle 6–12 temel teknoloji/araç beklenmektedir"],
        ["Sertifikasyon", f"{len(profile.certificates)} sertifika", "Kurumsal ön elemede en az 1–2 güncel sertifika rekabet avantajı sağlar"],
        ["Portföy / Projeler", f"{len(profile.projects)} proje kaydı", "2+ doğrulanabilir proje/vaka çalışması güçlü farklılaşma yaratır"],
        ["ATS ve Ölçülebilirlik", f"ATS {analysis.ats_score}/100", "75+ ATS puanı ve her rolde en az 1 nicel çıktı önerilir"],
    ]
    story.append(_styled_table(["Karşılaştırma Ekseni", "Adayın Mevcut Profili", "Genel Piyasa Referans Varsayımı"], bench_rows, [4.2 * cm, 4.6 * cm, CONTENT_W - 8.8 * cm], styles))

    # ------------------------------------------------------------------
    # SECTION 10: İş İlanları ve Uygun Pozisyonlar
    # ------------------------------------------------------------------
    story.append(PageBreak())
    story.extend(_section_heading(10, "İş İlanları ve Uygun Pozisyonlar", styles))
    if market and market.listings:
        listing_rows = [
            [
                f"{x.title[:48]}",
                x.company[:24],
                f"{x.city[:18]} / {x.work_mode}",
                ", ".join(x.required_skills[:4]) or "—",
                f"{x.source} ({x.posted_at or 'tarihsiz'})",
            ]
            for x in market.listings[:15]
        ]
        story.append(_styled_table(["Pozisyon", "Şirket", "Konum / Mod", "Öne Çıkan Beceriler", "Kaynak / Tarih"], listing_rows, [4.6 * cm, 2.8 * cm, 3.0 * cm, 4.0 * cm, CONTENT_W - 14.4 * cm], styles))
    else:
        story.append(
            _callout_box(
                "Canlı iş ilanı kaynaklarından eşleşen ilan alınamadığı için (veri bulunamadı) bu bölümde hiçbir "
                "sentetik veya temsili iş ilanı listelenmemiştir. Güncel ilanlara doğrudan erişmek için Bölüm 16'daki "
                "resmi iş platformu arama bağlantılarını kullanabilirsiniz.",
                styles,
                bg=colors.HexColor("#FEF2F2"),
                border=DANGER_RED,
            )
        )

    # ------------------------------------------------------------------
    # SECTION 11: Beceri Açığı Analizi (+ Matplotlib chart)
    # ------------------------------------------------------------------
    story.extend(_section_heading(11, "Beceri Açığı Analizi", styles))
    if comp:
        story.append(Paragraph(_esc(comp.comparison_note), styles["body"]))
        gap_img = _chart_skill_gap(req)
        if gap_img:
            story.append(gap_img)
            story.append(Spacer(1, 0.25 * cm))
        if comp.missing_skills:
            miss_rows = [
                [m.skill, m.priority, f"%{m.frequency_pct:.1f}", str(m.demand_count)]
                for m in comp.missing_skills[:12]
            ]
            story.append(_styled_table(["Eksik Beceri", "Öncelik", "İlan Oranı", "İlan Sayısı"], miss_rows, [6.5 * cm, 3.0 * cm, 3.5 * cm, CONTENT_W - 13.0 * cm], styles))
        else:
            story.append(Paragraph("Eşleştirilebilen eksik piyasa becerisi saptanmadı (veya canlı piyasa verisi mevcut değil).", styles["small"]))
    else:
        story.append(Paragraph("Beceri karşılaştırma çıktısı sağlanmadı.", styles["small"]))

    # ------------------------------------------------------------------
    # SECTION 12: Kariyer Fırsatları
    # ------------------------------------------------------------------
    story.append(PageBreak())
    story.extend(_section_heading(12, "Kariyer Fırsatları", styles))
    cp = analysis.career_potential
    opp_rows = [
        ["Mevcut Pozisyon Uyumu", cp.mevcut_pozisyona_uygunluk],
        ["Alternatif Meslekler", ", ".join(cp.alternatif_meslekler) or "—"],
        ["Hedeflenebilecek Üst Pozisyonlar", ", ".join(cp.ust_pozisyonlar) or "—"],
        ["Önerilen Uzmanlaşma Alanları", ", ".join(cp.uzmanlasma_alanlari) or "—"],
        ["Yöneticilik Potansiyeli", cp.yonetici_potansiyeli],
        ["Uzaktan Çalışma Fırsatları", cp.uzaktan_calisma_firsatlari],
    ]
    story.append(_styled_table(["Kariyer Boyutu", "Değerlendirme"], opp_rows, [5.0 * cm, CONTENT_W - 5.0 * cm], styles))

    # ------------------------------------------------------------------
    # SECTION 13: Eğitim ve Sertifika Önerileri
    # ------------------------------------------------------------------
    story.extend(_section_heading(13, "Eğitim ve Sertifika Önerileri", styles))
    edu_recs: list[list[str]] = []
    if roadmap:
        for it in (roadmap.short_term + roadmap.mid_term + roadmap.long_term):
            res_txt = "; ".join(f"{r.name} ({r.type})" for r in it.learning_resources[:2])
            edu_recs.append([it.title, it.category, it.estimated_duration, res_txt or "—"])
    if edu_recs:
        story.append(_styled_table(["Eğitim / Gelişim Konusu", "Kategori", "Tahmini Süre", "Önerilen Platformlar"], edu_recs, [5.4 * cm, 3.0 * cm, 2.4 * cm, CONTENT_W - 10.8 * cm], styles))
    else:
        story.append(Paragraph("Eğitim önerisi oluşturmak için yol haritası modülü çalıştırılmamıştır.", styles["small"]))

    # ------------------------------------------------------------------
    # SECTION 14: Kısa (0-3), Orta (3-6) ve Uzun (6-12) Vadeli Gelişim Planı
    # ------------------------------------------------------------------
    story.append(PageBreak())
    story.extend(_section_heading(14, "Kısa (0–3 Ay), Orta (3–6 Ay) ve Uzun (6–12 Ay) Vadeli Gelişim Planı", styles))
    if roadmap:
        story.append(Paragraph(_esc(roadmap.summary), styles["body"]))
        for phase_label, phase_items in [
            ("Kısa Vade (0–3 Ay)", roadmap.short_term),
            ("Orta Vade (3–6 Ay)", roadmap.mid_term),
            ("Uzun Vade (6–12 Ay)", roadmap.long_term),
        ]:
            story.append(Paragraph(phase_label, styles["h2"]))
            if not phase_items:
                story.append(Paragraph("Bu dönem için madde eklenmedi.", styles["small"]))
                continue
            p_rows = [
                [
                    it.title,
                    it.why_needed,
                    it.expected_benefit,
                    f"{it.priority}\n({it.estimated_duration})",
                ]
                for it in phase_items
            ]
            story.append(_styled_table(["Hedef / Eylem", "Neden Gerekli?", "Beklenen Fayda", "Öncelik / Süre"], p_rows, [4.2 * cm, 5.0 * cm, 5.0 * cm, CONTENT_W - 14.2 * cm], styles))
    else:
        story.append(Paragraph("Kariyer gelişim planı verisi sağlanmadı.", styles["small"]))

    # ------------------------------------------------------------------
    # SECTION 15: Sonuç ve Kişisel Öneriler
    # ------------------------------------------------------------------
    story.extend(_section_heading(15, "Sonuç ve Kişisel Öneriler", styles))
    story.append(
        Paragraph(
            f"<b>{_esc(candidate_name)}</b> için hazırlanan bu analiz, mevcut profilin güçlü taraflarını korurken "
            f"piyasa rekabetini en hızlı yükseltecek somut adımlara odaklanmaktadır. Öncelikli olarak ilk 90 gün içinde "
            f"ölçülebilir başarı ifadeleriyle CV'nin güçlendirilmesi, ATS puanının ({analysis.ats_score}/100) yukarı "
            "taşınması ve yüksek frekanslı beceri açıklarının uygulamalı bir vaka çalışmasıyla kapatılması önerilir.",
            styles["body"],
        )
    )
    closing_bullets = [
        "Her başvurudan önce hedef ilandaki kritik 3–5 anahtar kelimeyi özet ve deneyim maddelerinde doğal olarak yansıtın.",
        "Projelerinizi GitHub, portföy sitesi veya kısa teknik vaka dokümanlarıyla doğrulanabilir hale getirin.",
        "6 ayda bir piyasa araştırmasını yeniden çalıştırarak beceri eşleşme oranındaki gelişimi ölçün.",
    ]
    for cb in closing_bullets:
        story.append(Paragraph(f"• {_esc(cb)}", styles["bullet"]))

    # ------------------------------------------------------------------
    # SECTION 16: Araştırma Kaynakları, Veri Tarihleri ve Metodoloji Notu
    # ------------------------------------------------------------------
    story.append(Spacer(1, 0.35 * cm))
    story.extend(_section_heading(16, "Araştırma Kaynakları, Veri Tarihleri ve Metodoloji Notu", styles))
    meth_text = (
        f"Rapor Tarihi: {date_str}. CV Analiz Yöntemi: {analysis.analysis_mode} ({analysis.model_used}). "
        f"PDF Metin Çıkarma: {profile.extraction_method} (PyMuPDF / pypdf / isteğe bağlı RapidOCR). "
        "Piyasa Araştırması: Halka açık ve uyumlu iş ilanı API'leri (Remotive, Arbeitnow, The Muse ve yapılandırılmışsa "
        "Adzuna/JSearch/Jooble) üzerinden anlık HTTP istekleriyle toplanmıştır. Sentetik veri veya web kazıma (anti-bot aşımı) "
        "kullanılmamıştır."
    )
    story.append(Paragraph(_esc(meth_text), styles["body"]))

    if market and market.official_board_links:
        story.append(Paragraph("Doğrudan İlan ve İstatistik Portalları", styles["h2"]))
        link_rows = [[b.name, b.region, b.note] for b in market.official_board_links]
        story.append(_styled_table(["Platform", "Kapsam", "Açıklama"], link_rows, [4.2 * cm, 3.3 * cm, CONTENT_W - 7.5 * cm], styles))

    def make_canvas(*args, **kwargs):
        return NumberedCanvas(*args, report_title=report_title, report_date=date_str, **kwargs)

    doc.build(story, canvasmaker=make_canvas)
    buf.seek(0)
    return buf.read()
