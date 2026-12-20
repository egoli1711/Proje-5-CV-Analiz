# CV INTELLIGENCE – Proje Geliştirme Durumu (`DURUM.md`)

**Son Güncelleme:** 2026-12-20  
**Proje Dizini:** `C:\Users\Egoli\Desktop\vektorel yazılım\proje5-cv_project126`  
**GitHub Deposu:** https://github.com/egoli1711/Proje-5-CV-Analiz (Public, `main` — ilk commit: `6535c7e35782d145f8bac00f1c7f33fa3ac426a4`)  
**Mimari:** Next.js 15 App Router (`frontend/`) + Python FastAPI (`backend/`) + Supabase PostgreSQL/Storage (`supabase/schema.sql`, yerel geliştirme için otomatik `node:sqlite` + yerel dosya deposu)

---

## Aşama Özeti

| Aşama | Açıklama | Sorumlu Ajan | Durum |
|---|---|---|---|
| Aşama 0 | Başlangıç yedeği (`.backups/initial_state/`), `DURUM.md` ve uzman ajan kurulumu | Coordinator | ✅ Tamamlandı |
| Aşama 1 | Python FastAPI analiz motoru, PDF/OCR, 13 alan ayrıştırma, piyasa araştırma, karşılaştırma, yol haritası, A4 PDF rapor ve `pytest` | `backend-python-architect` | ✅ Tamamlandı |
| Aşama 2 | Supabase PostgreSQL + RLS + Storage şeması (`supabase/schema.sql`), `.env.example`, teknik/KVKK dokümantasyonu | `database-security-engineer` | ✅ Tamamlandı |
| Aşama 3 | Next.js SaaS frontend (`frontend/`), kurumsal tasarım sistemi, SQLite kalıcılık, auth/KVKK, 17 API route ve 12 sayfa | `frontend-saas-designer` | ✅ Tamamlandı |
| Aşama 4 | QA, güvenlik/izolasyon doğrulaması, canlı uçtan uca smoke testi, `README.md` ve final `DURUM.md` | `qa-verification-engineer` | ✅ Tamamlandı |

---

## Korunan Başlangıç Dosyaları

- `.backups/initial_state/` mevcut ve `backend/` ile `fronted/` yedeklerini içeriyor (2026-12-19 12:35:02).
- `backend/model.h5` — **0 bayt**, değiştirilmedi (LastWriteTime: `19.12.2026 11:43:49`).
- `fronted/app.py` — **0 bayt**, değiştirilmedi (LastWriteTime: `19.12.2026 12:10:13`).

---

## Ortam Bilgileri

- Node.js: `v24.19.0` (`node:sqlite` destekli)
- npm: `11.17.0` (`npm.cmd` / `npx.cmd`)
- Python: `3.12.10` (`pytest 8.4.2`, `reportlab 5.1.3`, `pypdf 7.4.2`, FastAPI, Uvicorn, Pydantic v2)
- Git: `2.56.1.windows.1`

---

## Test ve Doğrulama Sonuçları (Aşama 4)

### 1. Backend Birim & Entegrasyon Testleri (`pytest`)
- Komut: `python -m pytest -v` (`backend/` içinde)
- Sonuç: **8 passed in 4.92s** (çıkış kodu: **`0`**)
  - `test_health_endpoint` — PASSED
  - `test_invalid_file_rejection` — PASSED
  - `test_extract_turkish_cv_all_13_fields` — PASSED
  - `test_ai_analyzer_local_nlp_honesty_and_evidence` — PASSED
  - `test_market_research_strict_anti_fabrication` — PASSED
  - `test_skill_comparison_synonym_matching` — PASSED
  - `test_career_roadmap_mandatory_fields` — PASSED
  - `test_corporate_a4_pdf_report_generation` — PASSED

### 2. Frontend Statik Kontrolleri
- Önceki aşamada `npx.cmd tsc --noEmit` ve `npm.cmd run build` başarıyla geçti.
- Aşama 4'te `frontend/.next/BUILD_ID` doğrulandı (`19.12.2026 12:50:02`).
- Smoke test sırasında kaynak kod değişikliği gerekmediği için yeniden build alınmadı.

### 3. Canlı Uçtan Uca (E2E) Smoke Testi (FastAPI `:8000` + Next.js `next start` `:3000`)
- Geçici test betiği repo dışında tutuldu; her iki sunucu tek PowerShell komutunda `try ... finally` ile başlatılıp kapatıldı.
- **Sonuç:** İlk çalıştırmada **24 / 25 PASS, 1 FAIL (#25 HTTP durum kodu beklenti farkı)**; #25 ayrıca doğrulandı.

| # | Kontrol | Sonuç | Detay |
|---|---|---|---|
| 01 | Gerçek Türkçe CV PDF üretimi (ReportLab + Arial Unicode) | ✅ PASS | 43.989 bayt, 1 sayfa, `çğıİöşü ÇĞİÖŞÜ` doğrulandı |
| 02 | FastAPI `GET /health` | ✅ PASS | HTTP `200`, `ocr_available=true`, `analysis_mode_default=local_nlp_rubric` |
| 03 | 12 Next.js sayfası HTML `200` | ✅ PASS | `/`, `/auth`, `/dashboard`, `/cv-upload`, `/analysis`, `/market-research`, `/skill-comparison`, `/career-roadmap`, `/reports`, `/history`, `/settings`, `/admin` tamamı `200` |
| 04 | Oturumsuz `GET /api/cvs` | ✅ PASS | HTTP `401` |
| 05 | Oturumsuz `GET /api/admin/overview` | ✅ PASS | HTTP `401` |
| 06 | `data_processing_consent=false` ile kayıt | ✅ PASS | HTTP `400` |
| 07 | User A kaydı (`ai_transfer=false`) | ✅ PASS | HTTP `201`, `cvi_session` çerezi verildi |
| 08 | Normal User A `GET /api/admin/overview` | ✅ PASS | HTTP `403` |
| 09 | Geçersiz non-PDF yükleme (`fake.txt`) | ✅ PASS | HTTP `400` |
| 10 | Türkçe CV PDF yükleme ve 13 alan ayrıştırma | ✅ PASS | HTTP `201`, **13/13** alan mevcut ve dolu, `missing=[]`, `tr_ok=True`, `full_name=Çağrı Şahin` |
| 11 | `GET /api/cvs/<id>/file` | ✅ PASS | HTTP `200`, `application/pdf`, 43.989 bayt, `%PDF-` |
| 12 | `PATCH /api/cvs/<id>` onay/düzenleme | ✅ PASS | HTTP `200`, `user_confirmed=True` |
| 13 | AI rızası olmadan `POST /api/analysis` | ✅ PASS | HTTP `403`, `code=KVKK_AI_CONSENT_REQUIRED` |
| 14 | `PATCH /api/settings` ile `ai_transfer=true` | ✅ PASS | HTTP `200` |
| 15 | `POST /api/analysis` (Kategori A–F) | ✅ PASS | HTTP `201`, `mode=local_nlp_rubric`, `cats_ok=True`, `has_evidence=True`, skorlar sayısal (`career_fit=90`, `cv_quality=100`, `technical=86`, `market=91`, `growth=85`) |
| 16 | `POST /api/market-research` (`Python Developer`, `Remote`) | ✅ PASS | HTTP `201`, `sufficiency=sufficient`, 18 ilan, 3 kaynak, 8 resmi portal bağlantısı |
| 17 | `POST /api/comparison` | ✅ PASS | HTTP `201`, `match_score=62`, mevcut=21, eksik=7, avantaj=13 |
| 18 | `POST` + `PATCH /api/roadmap` | ✅ PASS | HTTP `201` / `200`, kısa=1, orta=4, uzun=3, 5 zorunlu alan dolu, toggle başarılı |
| 19 | `POST /api/reports` + indirme (A4 PDF) | ✅ PASS | Oluşturma `201`, indirme `200`, `application/pdf`, **395.177 bayt (~386 KB)**, **12 sayfa**, Türkçe metin `pypdf` ile doğrulandı |
| 20 | `GET /api/dashboard` (8 KPI, 6 grafik) | ✅ PASS | `kpis_populated=8/8`, `charts_populated=6/6`, boş grafik yok |
| 21 | 2. analiz + `GET /api/history/compare` | ✅ PASS | `an2=201`, `cmp=200`, delta değerleri hesaplandı |
| 22 | Kullanıcılar arası izolasyon (User B → User A) | ✅ PASS | `GET /api/cvs/<id>` → `404`, `/file` → `404`, report `/download` → `404` |
| 23 | Admin girişi ve `GET /api/admin/overview` | ✅ PASS | Login `200`, overview `200`, `fastapi_health=ok`, `audit_logs=14` |
| 24 | KVKK dışa aktarma (`GET /api/settings?export=1`) | ✅ PASS | HTTP `200` JSON |
| 25 | CV silme, User A & B hesap silme ve oturum iptali | ⚠️ Bilinçli Tasarım Notu | `del_cv=200`, `del_a=200`, `del_b=200`. `GET /api/auth/me` oturumsuz sayfalarda tarayıcı 401 konsol hatası üretmemek için **`200 { "user": null }`** döner (`frontend/src/app/api/auth/me/route.ts`). Ek doğrulama: `cvi_session` çerezi silindi (`cookie_present=False`), korumalı `GET /api/cvs` → **`401`**, silinen hesapla `POST /api/auth/login` → **`401`**. |

### 4. Temizlik ve SQLite Durumu
- Geçici FastAPI ve Next.js süreçleri sonlandırıldı (`PORTS_3000_8000_CLEAN=YES`).
- `frontend/data/uploads` ve `frontend/data/reports` boş.
- `frontend/data/cv_intelligence.db` içinde yalnızca 2 yerel seed kullanıcı kaldı (`demo@cvintelligence.local`, `admin@cvintelligence.local`); tüm test CV, analiz, rapor, araştırma ve karşılaştırma kayıtları kaskad olarak silindi (0 satır).

---

## Bilinen Tasarım Notları

1. `GET /api/auth/me`, oturum açılmamışsa HTTP `401` yerine `200 { "user": null, "data_mode": ..., "local_seed_enabled": ..., "consents": null }` döndürür. Bu, `app-shell.tsx` ve `auth/page.tsx` tarafından bilinçli olarak beklenmektedir. Korumalı tüm diğer API uç noktaları oturumsuz istekte `401` döner.
2. LLM API anahtarı tanımlanmadığında analiz motoru dürüstçe `local_nlp_rubric` modunda çalışır.

---

## Başlatma Komutları (Windows PowerShell 5.1)

```powershell
# Terminal 1 — FastAPI Backend (port 8000)
Set-Location -LiteralPath 'C:\Users\Egoli\Desktop\vektorel yazılım\proje5-cv_project126\backend'
python -m uvicorn app:app --host 127.0.0.1 --port 8000

# Terminal 2 — Next.js Frontend Production (port 3000)
Set-Location -LiteralPath 'C:\Users\Egoli\Desktop\vektorel yazılım\proje5-cv_project126\frontend'
npx.cmd next start -H 127.0.0.1 -p 3000
```
