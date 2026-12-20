from __future__ import annotations

import io
from dataclasses import dataclass
from typing import Literal

from pypdf import PdfReader

MAX_PDF_BYTES = 10 * 1024 * 1024  # 10 MB
LOW_TEXT_CHARS_PER_PAGE = 40


class PDFValidationError(ValueError):
    """Raised when an uploaded file fails PDF validation."""


@dataclass
class PDFExtractionResult:
    text: str
    page_count: int
    char_count: int
    extraction_method: Literal["text", "ocr", "hybrid"]
    ocr_used: bool
    ocr_available: bool
    ocr_note: str | None


def validate_pdf_bytes(data: bytes) -> None:
    if not data:
        raise PDFValidationError("Yüklenen dosya boş.")
    if len(data) > MAX_PDF_BYTES:
        mb = len(data) / (1024 * 1024)
        raise PDFValidationError(
            f"Dosya boyutu sınırı aşıldı ({mb:.2f} MB). Maksimum izin verilen boyut 10 MB'dir."
        )
    if not data.lstrip().startswith(b"%PDF-"):
        raise PDFValidationError(
            "Geçersiz dosya formatı. Yalnızca geçerli PDF (%PDF- başlığına sahip) dosyalar kabul edilir."
        )


def _load_ocr_engine():
    try:
        from rapidocr_onnxruntime import RapidOCR

        return RapidOCR(), None
    except Exception as exc:  # pragma: no cover - environment dependent
        return None, f"OCR motoru (rapidocr-onnxruntime) yüklenemedi: {exc}"


def _extract_text_pymupdf(data: bytes) -> tuple[list[str], int]:
    import pymupdf

    doc = pymupdf.open(stream=data, filetype="pdf")
    try:
        pages: list[str] = []
        for page in doc:
            pages.append((page.get_text("text") or "").strip())
        return pages, len(doc)
    finally:
        doc.close()


def _extract_text_pypdf(data: bytes) -> tuple[list[str], int]:
    reader = PdfReader(io.BytesIO(data))
    pages = [(page.extract_text() or "").strip() for page in reader.pages]
    return pages, len(reader.pages)


def _run_ocr_on_pages(data: bytes, page_indices: list[int]) -> tuple[dict[int, str], bool, str | None]:
    ocr_engine, err = _load_ocr_engine()
    if ocr_engine is None:
        return {}, False, err or "OCR motoru mevcut değil."

    try:
        import pymupdf
    except Exception as exc:  # pragma: no cover
        return {}, True, f"OCR için görüntü oluşturulamadı (pymupdf hatası): {exc}"

    results: dict[int, str] = {}
    doc = pymupdf.open(stream=data, filetype="pdf")
    try:
        for idx in page_indices:
            if idx >= len(doc):
                continue
            page = doc[idx]
            pix = page.get_pixmap(dpi=180, alpha=False)
            png_bytes = pix.tobytes("png")
            ocr_out, _ = ocr_engine(png_bytes)
            lines = [item[1] for item in (ocr_out or []) if isinstance(item, (list, tuple)) and len(item) >= 2 and item[1]]
            results[idx] = "\n".join(lines).strip()
        return results, True, None
    except Exception as exc:
        return results, True, f"OCR çalıştırma sırasında hata oluştu: {exc}"
    finally:
        doc.close()


def extract_text_from_pdf(data: bytes) -> PDFExtractionResult:
    """Validate PDF bytes and extract text with PyMuPDF, pypdf fallback, and optional OCR."""
    validate_pdf_bytes(data)

    page_texts: list[str] = []
    page_count = 0
    errors: list[str] = []

    try:
        page_texts, page_count = _extract_text_pymupdf(data)
    except Exception as exc:
        errors.append(f"PyMuPDF: {exc}")
        try:
            page_texts, page_count = _extract_text_pypdf(data)
        except Exception as exc2:
            errors.append(f"pypdf: {exc2}")
            raise PDFValidationError(f"PDF metin okuma başarısız oldu ({'; '.join(errors)}).") from exc2

    # If PyMuPDF produced completely empty text, also try pypdf before OCR
    if sum(len(t) for t in page_texts) == 0:
        try:
            alt_texts, alt_count = _extract_text_pypdf(data)
            if sum(len(t) for t in alt_texts) > 0:
                page_texts, page_count = alt_texts, alt_count
        except Exception:
            pass

    page_count = max(page_count, len(page_texts))
    total_chars = sum(len(t) for t in page_texts)
    avg_chars = total_chars / page_count if page_count > 0 else 0.0

    low_text_indices = [
        i for i, t in enumerate(page_texts) if len(t.strip()) < LOW_TEXT_CHARS_PER_PAGE
    ]
    needs_ocr = page_count > 0 and (avg_chars < LOW_TEXT_CHARS_PER_PAGE or len(low_text_indices) > 0)

    ocr_available = False
    ocr_used = False
    ocr_note: str | None = None
    method: Literal["text", "ocr", "hybrid"] = "text"

    # Always report availability honestly if OCR is triggered; otherwise check lightly
    if needs_ocr:
        ocr_texts, ocr_available, ocr_err = _run_ocr_on_pages(data, low_text_indices)
        recovered_chars = 0
        for idx, text in ocr_texts.items():
            if text and len(text) > len(page_texts[idx]):
                page_texts[idx] = text
                recovered_chars += len(text)
                ocr_used = True

        if ocr_used:
            if total_chars < LOW_TEXT_CHARS_PER_PAGE:
                method = "ocr"
                ocr_note = (
                    f"Taranmış/düşük metinli PDF tespit edildi; RapidOCR ile {recovered_chars} karakter kurtarıldı."
                )
            else:
                method = "hybrid"
                ocr_note = (
                    f"Bazı sayfalarda düşük metin tespit edildi; metin katmanı ve RapidOCR hibrit olarak kullanıldı "
                    f"(+{recovered_chars} karakter)."
                )
        elif not ocr_available:
            ocr_note = (
                ocr_err
                or "Taranmış veya düşük metinli PDF tespit edildi ancak OCR motoru kullanılamıyor. "
                "Lütfen metin seçilebilir bir PDF yükleyin."
            )
        elif ocr_err:
            ocr_note = ocr_err
        else:
            ocr_note = "Düşük metinli sayfalarda OCR denendi ancak ek okunabilir metin bulunamadı."
    else:
        try:
            import rapidocr_onnxruntime  # noqa: F401

            ocr_available = True
        except Exception:
            ocr_available = False
        ocr_note = None

    full_text = "\n\n".join(t for t in page_texts if t).strip()
    return PDFExtractionResult(
        text=full_text,
        page_count=page_count,
        char_count=len(full_text),
        extraction_method=method,
        ocr_used=ocr_used,
        ocr_available=ocr_available,
        ocr_note=ocr_note,
    )
