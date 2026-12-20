# CV INTELLIGENCE — Sistem Mimarisi (`ARCHITECTURE.md`)

**Sürüm:** 1.0.0  
**Tarih:** 2026-12-19  
**Proje Dizini:** `proje5-cv_project126`  
**Temel Yığın:** Next.js App Router (`frontend/`) + Python FastAPI (`backend/`) + Supabase PostgreSQL/Storage (yerel geliştirme için otomatik `node:sqlite` + yerel dosya deposu yedeği)

---

## 1. Genel Sistem Diyagramı

```mermaid
flowchart LR
    User["Kullanici Tarayicisi"]
    NextUI["Next.js App Router UI (frontend/)"]
    NextAPI["Next.js Sunucu API Katmani (Route Handlers)"]
    FastAPI["Python FastAPI Analiz Motoru (backend/)"]
    SupaDB["Supabase PostgreSQL (RLS Etkin)"]
    SupaStore["Supabase Private Storage (cv-uploads / generated-reports)"]
    LocalDB["Yerel SQLite (node:sqlite)"]
    LocalStore["Yerel Dosya Deposu"]
    LLM["Harici LLM API (OpenAI / Gemini / Anthropic)"]
    LocalEngine["Kural Tabanli Yerel Analiz Motoru"]
    JobAPI["Resmi Is Ilani API'leri (Adzuna / JSearch / Jooble)"]

    User -->|"HTTPS / HttpOnly Cookie"| NextUI
    NextUI -->|"Sunucu Islemleri"| NextAPI
    NextAPI -->|"Dahili HTTP (FASTAPI_URL)"| FastAPI

    NextAPI -->|"DATA_MODE=supabase / auto"| SupaDB
    NextAPI -->|"DATA_MODE=supabase / auto"| SupaStore
    NextAPI -->|"DATA_MODE=local / fallback"| LocalDB
    NextAPI -->|"DATA_MODE=local / fallback"| LocalStore

    FastAPI -->|"KVKK Riza Kontrolu + Anahtar Varsa"| LLM
    FastAPI -->|"Riza Yoksa / Anahtar Yoksa"| LocalEngine
    FastAPI -->|"Izinli API Sorgusu"| JobAPI
```

### Temel Tasarım İlkeleri
1. **Sunucu Taraflı Güvenlik Sınırı:** Tarayıcı doğrudan `backend/` FastAPI servisine, LLM API'lerine veya iş ilanı API'lerine bağlanmaz; tüm gizli anahtarlar ve dış servis çağrıları sunucu tarafında (`Next.js Route Handlers` ve `FastAPI`) izole edilir.
2. **Çift Kalıcılık (Dual Persistence):** Bulut ortam değişkenleri tanımlı değilse uygulama kırılmadan otomatik olarak yerel `node:sqlite` ve yerel dosya deposu moduna düşer.
3. **Şeffaf Yapay Zeka Kullanımı:** Her analiz ve rapor kaydında hangi modun (`llm`, `hybrid`, `rule_based`, `legacy_local`) ve hangi modelin (`model_used`) çalıştığı açıkça saklanır ve kullanıcıya gösterilir.
4. **KVKK Öncelikli Veri Akışı:** Harici AI API'lerine CV metni gönderilmeden önce kullanıcının açık rızası (`kvkk_consents` ve `profiles.kvkk_ai_consent`) doğrulanır.

---

## 2. Çift Kalıcılık Stratejisi (`DATA_MODE`)

Sistem `.env.example` içindeki `DATA_MODE` değişkeni ile üç modda çalışır:

| Mod | Davranış | Veritabanı | Dosya Deposu |
|---|---|---|---|
| `auto` (varsayılan) | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` ve `SUPABASE_SERVICE_ROLE_KEY` tanımlıysa Supabase, değilse yerel mod | Supabase PostgreSQL veya `node:sqlite` | Private Bucket veya yerel klasör |
| `supabase` | Yalnızca bulut Supabase altyapısını zorunlu kılar; eksik anahtarda hata verir | Supabase PostgreSQL (`supabase/schema.sql`) | `cv-uploads` ve `generated-reports` |
| `local` | Tamamen çevrimdışı / yerel geliştirme ve demo ortamı sağlar (`LOCAL_SEED_DEMO=true` ile örnek veri) | Node.js `v24` yerleşik `node:sqlite` | Yerel disk dizini |

### Veritabanı Şema Eşliği
Her iki kalıcılık katmanı da aynı mantıksal varlık modelini korur:
- **Kimlik ve Rıza:** `profiles`, `kvkk_consents`, `audit_logs`
- **CV Yaşam Döngüsü:** `cv_documents`, `cv_versions`, `cv_parsed_profiles` (13 standart alan)
- **Analiz ve Piyasa:** `cv_analyses`, `market_research_runs`, `job_listings`, `skill_comparisons`, `career_roadmaps`, `pdf_reports`
- **Gelecek Modüller (Bölüm 11):** `career_goals`, `job_applications`, `interview_prep_sessions`, `linkedin_profiles`, `job_match_analyses`

Detaylı PostgreSQL şeması, indeksler ve RLS politikaları [schema.sql](../supabase/schema.sql) dosyasında tanımlıdır.

---

## 3. Backend FastAPI Servis Haritası (`backend/`)

Python 3.12 üzerinde çalışan FastAPI servisi aşağıdaki çekirdek sorumlulukları modüler biçimde üstlenir:

| Servis / Modül | Sorumluluk | Çıktı / Şema Bağlantısı |
|---|---|---|
| **Dosya Doğrulama & Metin Çıkarma** | PDF/DOCX/görsel doğrulama, boyut kontrolü (`MAX_UPLOAD_SIZE_MB`), SHA-256 özeti, metin çıkarma ve gerektiğinde OCR fallback | `cv_versions` (`sha256_hash`, `extraction_method`, `ocr_used`, `page_count`, `raw_text`) |
| **13 Alanlı CV Ayrıştırıcı** | Kişisel bilgi, mesleki ünvan, özet, deneyim yılı, eğitim, iş deneyimi, teknik/sosyal beceriler, diller, sertifikalar, projeler, yayın/ödüller ve ek bilgiler; alan bazlı güven skoru, eksik ve belirsiz alan tespiti | `cv_parsed_profiles` |
| **CV Skorlama & Analiz Motoru** | Çok boyutlu puanlama (`career_fit_score`, `cv_quality_score`, `technical_score`, `market_competitiveness_score`, `growth_potential_score`, `ats_score`), deneyim seviyesi ve öneriler | `cv_analyses` |
| **Piyasa Araştırma Toplayıcısı** | Adzuna, JSearch ve Jooble API entegrasyonu; veri yeterlilik değerlendirmesi (`sufficient` / `limited` / `insufficient`) ve resmi iş panosu bağlantıları | `market_research_runs`, `job_listings` |
| **Yetkinlik Karşılaştırma Motoru** | Aday CV'si ile piyasa ilanlarındaki beceri taleplerini eşleştirme, güçlü yön ve boşluk analizi | `skill_comparisons` |
| **Kariyer Yol Haritası Üreticisi** | Hedef role yönelik kısa, orta ve uzun vadeli aksiyon planları | `career_roadmaps` |
| **A4 PDF Rapor Üreticisi** | Türkçe karakter destekli, kurumsal tasarımlı A4 PDF rapor üretimi | `pdf_reports` ve `generated-reports` deposu |

> **Not:** Mevcut korunan başlangıç dosyası `backend/model.h5` ve eski `fronted/app.py` dosyası proje geçmişi için korunur ve yeni servisler tarafından silinmez/bozulmaz.

---

## 4. Yapay Zeka Sağlayıcı Soyutlaması ve Şeffaf Fallback

AI katmanı tek bir sağlayıcıya bağımlı değildir; aşağıdaki öncelik zinciriyle çalışır:

1. **Ön Koşul Kontrolü (KVKK Gate):** Kullanıcının `kvkk_ai_consent` izni yoksa hiçbir harici LLM API'si çağrılmaz; doğrudan yerel kural tabanlı motor devreye girer.
2. **Sağlayıcı Seçim Sırası:**
   - `OPENAI_API_KEY` tanımlıysa -> OpenAI (`OPENAI_MODEL`, varsayılan `gpt-4o-mini`)
   - Değilse `GEMINI_API_KEY` tanımlıysa -> Google Gemini (`GEMINI_MODEL`, varsayılan `gemini-2.0-flash`)
   - Değilse `ANTHROPIC_API_KEY` tanımlıysa -> Anthropic Claude (`ANTHROPIC_MODEL`, varsayılan `claude-3-5-sonnet-latest`)
   - Hiçbiri tanımlı değilse veya harici çağrı zaman aşımı/kota hatası verirse -> **Deterministik Kural Tabanlı Yerel Motor** (`deterministic-v1`)
3. **Şeffaflık:** Her yanıt ve veritabanı kaydı `analysis_mode` (`llm` | `hybrid` | `rule_based` | `legacy_local`) ve `model_used` alanlarıyla etiketlenir. Kullanıcı sahte bir "AI sonucu" ile yanıltılmaz.

---

## 5. Uyumlu Piyasa Araştırması Mimarisi

- **İzinsiz Scraping Yoktur:** Sistem LinkedIn, Kariyer.net veya diğer sitelerden izinsiz HTML kazıma yapmaz.
- **Resmi / İzinli API Kaynakları:**
  - **Adzuna API:** `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`, `ADZUNA_COUNTRY` (varsayılan `gb`)
  - **JSearch API:** `JSEARCH_API_KEY`
  - **Jooble API:** `JOOBLE_API_KEY`
- **Veri Yeterlilik Göstergesi:** Dönen ilan sayısına ve güncelliğine göre `sufficient`, `limited` veya `insufficient` sınıflandırması ve kullanıcıya açık `sufficiency_note` açıklaması üretilir.
- **Resmi Bağlantılar:** API anahtarları eksik olduğunda veya Türkiye odaklı yerel ilan kapsamı dar olduğunda `official_board_links` alanında resmi iş arama platformlarına doğrudan bağlantılar sunulur.

---

## 6. PDF Rapor Üretim Hattı (Pipeline)

1. Kullanıcı ilgili `version_id`, `analysis_id` ve isteğe bağlı `research_run_id` seçerek rapor isteği gönderir.
2. Next.js API katmanı kullanıcı yetkisini ve kaynak sahipliğini doğrular, verileri FastAPI rapor endpoint'ine iletir.
3. FastAPI Türkçe tipografiyi destekleyen A4 PDF dokümanını oluşturur; sayfa sayısı ve dosya boyutunu hesaplar.
4. Üretilen PDF:
   - `supabase` modunda private `generated-reports` bucket'ına `{user_id}/{report_id}.pdf` yoluyla yüklenir.
   - `local` modunda yerel rapor deposuna yazılır.
5. `pdf_reports` tablosuna metadata kaydedilir ve indirme yalnızca oturum sahibinin yetki kontrolünden geçen kısa ömürlü imzalı URL veya korumalı API akışı üzerinden sağlanır.

---

## 7. Güvenlik Sınırları

| Katman | Uygulanan Kontrol |
|---|---|
| **Kimlik & Oturum** | Supabase Auth JWT veya `SESSION_SECRET` ile imzalanmış `HttpOnly` oturum çerezi |
| **Yetkilendirme & İzolasyon** | Tüm `public.*` tablolarda RLS aktif (`auth.uid() = user_id`); yönetici okuma politikalarında özyinelemesiz `public.is_admin()` fonksiyonu |
| **Rol Yükseltme Koruması** | `handle_new_user()` her kullanıcıyı `'user'` rolüyle açar; `trg_profiles_prevent_role_escalation` kullanıcıların kendi rolünü değiştirmesini engeller |
| **Dosya Depolama** | `cv-uploads` ve `generated-reports` bucket'ları `public = false`; yol kısıtı `(storage.foldername(name))[1] = auth.uid()::text` |
| **Dosya Doğrulama** | Boyut limiti (`MAX_UPLOAD_SIZE_MB=10`), MIME türü kontrolü, SHA-256 özeti |
| **Gizli Anahtar İzolasyonu** | `SUPABASE_SERVICE_ROLE_KEY`, LLM ve Job API anahtarları yalnızca sunucu ortamında okunur |
| **Ağ / CORS** | FastAPI yalnızca `ALLOWED_ORIGINS` listesinde tanımlı kaynaklardan gelen isteklere izin verir |
| **Denetim İzi** | Kritik veri işlemleri `audit_logs` tablosuna kaydedilir; kullanıcılar denetim kayıtlarını güncelleyemez (`UPDATE` reddedilir) |

---

## 8. Genişletilebilirlik Yol Haritası (Bölüm 11 Modülleri)

`supabase/schema.sql` dosyasında gelecek modüller için RLS ve indeksleri hazır tablolar önceden oluşturulmuştur:

1. **`career_goals`** — Kariyer hedefleri, yol haritası bağlantısı, öncelik, durum ve yüzde ilerleme takibi.
2. **`job_applications`** — Kayıtlı ilanlardan veya harici bağlantılardan iş başvurusu yaşam döngüsü (`saved` -> `applied` -> `screening` -> `interview` -> `offer`/`rejected`/`withdrawn`).
3. **`interview_prep_sessions`** — Hedef role ve CV sürümüne özel teknik/davranışsal/İK mülakat soruları, kullanıcı yanıtları ve değerlendirme puanları.
4. **`linkedin_profiles`** — Kullanıcının kendi yapıştırdığı LinkedIn başlık/özet/bölüm verileri üzerinde CV tutarlılık ve optimizasyon analizi (scraping yapılmaz).
5. **`job_match_analyses`** — Belirli bir iş ilanı metnine karşı CV uyum puanı, eksik yetkinlikler ve ATS anahtar kelime boşluk raporu.

Bu yapı sayesinde gelecek sürümlerde veritabanı göçü (migration) riski en aza indirilmiş, mevcut izolasyon ve güvenlik standardı ilk günden tüm modüllere yayılmıştır.
