# CV INTELLIGENCE

Türkçe odaklı, KVKK uyumlu, kanıta dayalı **Yapay Zekâ Destekli CV Analiz, Piyasa Araştırması ve Kariyer Yol Haritası** SaaS platformu.

---

## Özellikler

- **PDF / OCR Özgeçmiş Ayrıştırma (13 Alan):** Metin tabanlı ve taranmış Türkçe PDF özgeçmişleri (`çğıİöşü ÇĞİÖŞÜ`) yüksek doğrulukla ayrıştırır; ad-soyad, meslek, uzmanlık, eğitim, iş deneyimi, deneyim süreleri, teknik beceriler, yazılım/araçlar, sertifikalar, yabancı diller, projeler, yönetim ve kişisel becerileri çıkarır ve kullanıcı onayına (`PATCH /api/cvs/[id]`) sunar.
- **Kanıta Dayalı CV Analizi (Kategori A–F):** Mesleki yeterlilik, CV kalitesi, kariyer potansiyeli, güçlü yönler, geliştirilecek alanlar ve risk analizini üretir. LLM anahtarı yapılandırılmadığında şeffaf biçimde `local_nlp_rubric` modunda çalışır ve her değerlendirmeye metin kanıtı (`evidence`) ekler.
- **Gerçek Piyasa Araştırması:** Sahte ilan üretmeden açık kaynaklardan güncel ilanları sorgular; veri yeterlilik durumunu (`sufficient` / `limited` / `unavailable`) dürüstçe raporlar ve Türkiye/küresel resmi kariyer portalları için doğrudan bağlantılar sunar.
- **Beceri Karşılaştırması:** Eş anlamlı/Türkçe-İngilizce terim eşleştirme desteğiyle uyum skoru (`match_score`), mevcut beceriler, eksik beceriler ve avantaj sağlayan becerileri çıkarır.
- **Kariyer Yol Haritası:** Kısa, orta ve uzun vadeli adımları 5 zorunlu alanla (`why_needed`, `expected_benefit`, `priority`, `estimated_duration`, `learning_resources`) oluşturur ve adım tamamlama durumunu kalıcı olarak saklar.
- **Kurumsal A4 PDF Raporu:** Türkçe karakterleri koruyan, grafik/tablo destekli çok sayfalı A4 PDF rapor üretir ve özel depolama alanından yetkili indirme sağlar.
- **Dashboard & Geçmiş Karşılaştırma:** 8 KPI kartı ve 6 grafik serisini tamamen kalıcı veritabanı kayıtlarından besler; iki farklı CV analizini delta değerleriyle karşılaştırır.
- **KVKK ve Çok Kullanıcılı Güvenlik:** Kayıt sırasında zorunlu veri işleme aydınlatma onayı, AI analizi öncesi ayrı `ai_transfer` açık rıza kapısı (`403 KVKK_AI_CONSENT_REQUIRED`), kullanıcılar arası sıkı kaynak izolasyonu, veri dışa aktarma (`GET /api/settings?export=1`), denetim kayıtları (`audit_logs`) ve kalıcı hesap/dosya silme.
- **Çift Kalıcılık Modu:** Üretim için Supabase PostgreSQL + RLS + Storage şeması (`supabase/schema.sql`), yerel geliştirme için otomatik `node:sqlite` + yerel dosya deposu.

---

## Mimari ve Klasör Yapısı

```text
proje5-cv_project126/
├── backend/                     # Python FastAPI analiz ve PDF motoru (port 8000)
│   ├── app.py                   # FastAPI uç noktaları (/health, extract, analyze, market, compare, roadmap, report)
│   ├── schemas.py               # Pydantic v2 veri şemaları
│   ├── requirements.txt         # Python bağımlılıkları
│   ├── model.h5                 # Korunan başlangıç dosyası (0 bayt — değiştirilmedi)
│   ├── services/                # Modüler iş mantığı
│   │   ├── pdf_extractor.py     # PDF metin + OCR ayrıştırma
│   │   ├── cv_parser.py         # 13 alanlı Türkçe CV ayrıştırıcı
│   │   ├── ai_analyzer.py       # A–F kategorili LLM / local_nlp_rubric analiz motoru
│   │   ├── market_research.py   # Dürüst veri yeterlilikli piyasa araştırma servisi
│   │   ├── comparison_engine.py # Eş anlamlı destekli beceri karşılaştırma
│   │   ├── roadmap_engine.py    # Kısa/orta/uzun vadeli kariyer yol haritası motoru
│   │   ├── pdf_report.py        # Türkçe karakter destekli kurumsal A4 PDF üretici
│   │   └── taxonomy.py          # Beceri/meslek taksonomisi
│   └── tests/
│       └── test_backend.py      # 8 adet pytest birim/entegrasyon testi
├── frontend/                    # Next.js 15 App Router SaaS arayüzü & API katmanı (port 3000)
│   ├── src/app/                 # 12 sayfa: /, /auth, /dashboard, /cv-upload, /analysis,
│   │                            # /market-research, /skill-comparison, /career-roadmap,
│   │                            # /reports, /history, /settings, /admin
│   ├── src/app/api/             # 17 Route Handler (Auth, CVs, Analysis, Market, Comparison,
│   │                            # Roadmap, Reports, Dashboard, History, Settings, Admin)
│   └── src/lib/                 # auth, db (node:sqlite), kvkk, storage, fastapi client, types
├── fronted/
│   └── app.py                   # Korunan başlangıç dosyası (0 bayt — değiştirilmedi)
├── supabase/
│   └── schema.sql               # PostgreSQL + RLS + Storage üretim şeması
├── docs/
│   ├── KURULUM.md               # Detaylı kurulum rehberi
│   ├── ARCHITECTURE.md          # Sistem mimarisi ve veri akışı
│   └── KVKK_GUVENLIK.md         # KVKK uyumluluk ve güvenlik tasarımı
├── .backups/initial_state/      # Değişiklik öncesi başlangıç yedeği
├── .env.example                 # Ortam değişkeni şablonu
├── DURUM.md                     # Geliştirme ve doğrulama durumu
└── README.md                    # Bu dosya
```

> **Korunan Dosyalar:** `backend/model.h5` (0 bayt) ve `fronted/app.py` (0 bayt) başlangıçtaki halleriyle korunmuştur; `.backups/initial_state/` altında yedekleri mevcuttur.

---

## Hızlı Başlangıç (Windows PowerShell 5.1)

> Not: Windows PowerShell 5.1'de `&&` yerine `;` kullanın ve `npm.cmd` / `npx.cmd` komutlarını çalıştırın.

### 1. Python FastAPI Backend (Terminal 1 — Port 8000)

```powershell
Set-Location -LiteralPath 'C:\Users\Egoli\Desktop\vektorel yazılım\proje5-cv_project126\backend'
python -m pip install -r requirements.txt
python -m uvicorn app:app --host 127.0.0.1 --port 8000
```

Sağlık kontrolü: `http://127.0.0.1:8000/health`

### 2. Next.js Frontend (Terminal 2 — Port 3000)

Geliştirme modu:

```powershell
Set-Location -LiteralPath 'C:\Users\Egoli\Desktop\vektorel yazılım\proje5-cv_project126\frontend'
npm.cmd install
npm.cmd run dev
```

Üretim derlemesi ve başlatma:

```powershell
Set-Location -LiteralPath 'C:\Users\Egoli\Desktop\vektorel yazılım\proje5-cv_project126\frontend'
npx.cmd tsc --noEmit; if ($LASTEXITCODE -eq 0) { npm.cmd run build }; if ($LASTEXITCODE -eq 0) { npx.cmd next start -H 127.0.0.1 -p 3000 }
```

Uygulama adresi: `http://127.0.0.1:3000`

---

## Yerel Geliştirme Test Hesapları

> **Uyarı:** Aşağıdaki hesaplar yalnızca yerel geliştirme (`node:sqlite` seed) ortamı içindir; üretim ortamında devre dışı bırakılmalı ve kullanılmamalıdır.

| Rol | E-posta | Şifre |
|---|---|---|
| Yönetici (Admin) | `admin@cvintelligence.local` | `Admin1234!` |
| Standart Kullanıcı (Demo) | `demo@cvintelligence.local` | Yerel seed yapılandırmasına bakınız |

---

## Dokümantasyon

- [Kurulum Rehberi (`docs/KURULUM.md`)](docs/KURULUM.md)
- [Sistem Mimarisi (`docs/ARCHITECTURE.md`)](docs/ARCHITECTURE.md)
- [KVKK ve Güvenlik (`docs/KVKK_GUVENLIK.md`)](docs/KVKK_GUVENLIK.md)
- [Ortam Değişkenleri Şablonu (`.env.example`)](.env.example)
- [Supabase Üretim Şeması (`supabase/schema.sql`)](supabase/schema.sql)
- [Proje Durum ve Test Raporu (`DURUM.md`)](DURUM.md)

---

## Test Sonuçları Özeti

- **Backend (`pytest -v`):** **8 / 8 PASSED** (`4.92s`, çıkış kodu `0`)
  - `/health`, geçersiz dosya reddi, 13 alanlı Türkçe CV ayrıştırma, `local_nlp_rubric` dürüstlük/kanıt kontrolü, piyasa araştırması sahte ilan engelleme, eş anlamlı beceri karşılaştırma, zorunlu yol haritası alanları ve kurumsal A4 PDF üretimi doğrulandı.
- **Frontend Statik Doğrulama:** `npx.cmd tsc --noEmit` ve `npm.cmd run build` başarılı (üretim `.next/BUILD_ID` doğrulandı).
- **Canlı Uçtan Uca (E2E) Duman Testi (FastAPI `:8000` + Next.js Production `:3000`):**
  - 25 kontrolden **24'ü doğrudan beklendiği gibi PASS**, 1'i (`/api/auth/me` HTTP kodu) tasarım farkı nedeniyle ayrıca doğrulandı: `DELETE /api/settings` sonrasında `GET /api/auth/me` bilinçli tasarım gereği `200 { "user": null }` döner (tarayıcı konsolunda oturumsuz sayfalarda 401 gürültüsü oluşmaması için); aynı anda `cvi_session` çerezi silinmekte, korumalı `GET /api/cvs` **`401`** ve silinen hesapla tekrar `POST /api/auth/login` **`401`** dönmektedir.
  - Üretilen kurumsal A4 PDF rapor: **12 sayfa**, **395.177 bayt (~386 KB)**, `%PDF-` başlığı ve Türkçe karakterler (`çğıİöşü`) `pypdf` ile yeniden okunarak doğrulandı.
  - Kullanıcılar arası izolasyon (`User B` -> `User A` CV, CV dosyası ve PDF raporu): **`404 / 404 / 404`**.
  - KVKK açık rıza kapısı: `ai_transfer` rızası olmadan `POST /api/analysis` **`403 KVKK_AI_CONSENT_REQUIRED`**.
  - Temizlik doğrulandı: Geçici test kullanıcıları ve dosyaları silindi, `3000` ve `8000` portları temizlendi.
