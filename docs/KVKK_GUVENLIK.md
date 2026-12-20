# CV INTELLIGENCE — KVKK (6698) ve Güvenlik Politikası (`KVKK_GUVENLIK.md`)

**Kapsam:** 6698 Sayılı Kişisel Verilerin Korunması Kanunu (KVKK) uyumu, bilgi güvenliği kontrolleri, veri saklama/imha esasları ve olay müdahale prosedürü.  
**Sürüm:** 1.0.0  
**Tarih:** 2026-12-19

> **Yasal Uyarı:** Bu doküman teknik ve mimari uyum rehberidir; canlı üretime geçiş öncesinde kurumun hukuk müşaviri veya KVKK danışmanı tarafından gözden geçirilip onaylanmalıdır.

---

## 1. KVKK 6698 Uyum Kontrol Listesi

- [ ] **Aydınlatma Yükümlülüğü (Md. 10):** Kayıt ve CV yükleme öncesinde kullanıcıya güncel Aydınlatma Metni sunulur.
- [ ] **Açık Rıza Yönetimi (Md. 5/1, Md. 9):**
  - `data_processing` (KVKK temel veri işleme)
  - `ai_transfer` (Harici LLM API sağlayıcılarına aktarım — **varsayılan `false`**)
  - `market_matching` (Piyasa ilanları ile yetkinlik eşleştirme)
- [ ] **Rıza Geri Alma Hakkı:** Kullanıcı açık rızasını istediği an geri çekebilir (`revoked_at` kaydedilir, `profiles.kvkk_ai_consent` `false` yapılır).
- [ ] **Veri Minimizasyonu (Md. 4):** Harici AI API çağrılarında yalnızca analiz için gerekli yapılandırılmış metin gönderilir; gereksiz doğrudan kimlik alanlarının maskelenmesi önerilir.
- [ ] **Erişim İzolasyonu (Md. 12):** Tüm `public.*` tablolarda Row Level Security (RLS) ve private Storage bucket izolasyonu uygulanır.
- [ ] **Yurtdışı Aktarım Şeffaflığı (Md. 9):** OpenAI, Google Gemini ve Anthropic API sunucuları yurtdışında bulunduğundan, açık rıza verilmedikçe CV metni bu servislere **hiçbir koşulda gönderilmez**; yerel kural tabanlı motor kullanılır.
- [ ] **Saklama ve İmha (Md. 7):** Tekil CV silme, tüm veri dışa aktarma (export) ve tam hesap silme akışları tanımlıdır.
- [ ] **Denetim İzi (Audit Log):** Rıza, erişim, rapor indirme ve silme olayları `public.audit_logs` tablosunda kayıt altına alınır.
- [ ] **İzinsiz Veri Toplama Yasağı:** Üçüncü taraf iş ilanı veya LinkedIn sayfalarından izinsiz scraping yapılmaz.
- [ ] **Veri İhlali Bildirimi (Md. 12/5):** Şüpheli ihlallerde 72 saat içinde KVKK Kurulu'na ve etkilenen ilgili kişilere bildirim süreci hazırdır.

---

## 2. Aydınlatma Metni Şablonu (KVKK Md. 10)

> **Veri Sorumlusu:** `[Şirket / Kurum Ünvanı]`, `[Adres]`, `[E-posta / KEP Adresi]`
>
> **İşlenen Kişisel Veriler:** Kimlik ve iletişim bilgileri (ad-soyad, e-posta, telefon, şehir), mesleki deneyim, eğitim, yetkinlik, sertifika, proje, yabancı dil ve referans bilgileri, yüklenen CV dosyaları, oluşturulan analiz skorları ve PDF raporları, rıza ve işlem denetim kayıtları (IP adresi ve zaman damgası).
>
> **İşleme Amaçları:**
> 1. Kullanıcı hesabının oluşturulması ve kimlik doğrulama süreçlerinin yürütülmesi.
> 2. Yüklenen özgeçmişlerin metin çıkarma, 13 alanlı ayrıştırma ve ATS/kalite analizinin yapılması.
> 3. Kullanıcının açık rızası bulunması hâlinde harici yapay zeka API'leri aracılığıyla gelişmiş analiz ve kariyer önerilerinin üretilmesi.
> 4. İzinli iş ilanı API'leri kullanılarak piyasa yetkinlik karşılaştırmasının yapılması.
> 5. Bilgi güvenliğinin ve hukuki yükümlülüklerin yerine getirilmesi (denetim izi).
>
> **Hukuki Sebepler (Md. 5 & Md. 9):** Sözleşmenin kurulması/ifası (Md. 5/2-c), veri sorumlusunun hukuki yükümlülüğü (Md. 5/2-ç), meşru menfaat (Md. 5/2-f) ve yurtdışı/harici yapay zeka aktarımı için **açık rıza** (Md. 5/1, Md. 9).
>
> **Veri Aktarımı:** Kişisel veriler üçüncü kişilere pazarlama amacıyla satılmaz. Yalnızca kullanıcının açık rızası (`ai_transfer`) varsa analiz amacıyla seçili LLM sağlayıcısına (OpenAI / Google Gemini / Anthropic) ve altyapı hizmeti kapsamında Supabase bulut ortamına (etkinleştirilmişse) aktarılabilir.
>
> **Saklama Süresi:** Hesap aktif olduğu sürece; silme talebinde derhal imha edilir. Denetim kayıtları yasal zamanaşımı ve güvenlik gereksinimleri kapsamında en fazla 24 ay tutulur.
>
> **İlgili Kişinin Hakları (Md. 11):** Verilerinizin işlenip işlenmediğini öğrenme, bilgi talep etme, düzeltme, silme/yok etme, aktarılan üçüncü kişileri bilme, otomatik analiz sonuçlarına itiraz etme ve zarar hâlinde tazminat talep etme haklarına sahipsiniz. Başvurularınızı `[kvkk@ornek-alan-adi.com]` adresine iletebilirsiniz.

---

## 3. Veri Envanteri

| Tablo / Depo | Kişisel Veri İçeriği | Hassasiyet | Saklama Önerisi |
|---|---|---|---|
| `public.profiles` | Ad-soyad, rol, meslek, hedef rol, AI rıza bayrağı | Orta | Hesap silinene kadar |
| `public.cv_documents` | CV başlığı, aktiflik bilgisi | Düşük | Hesap / CV silinene kadar |
| `public.cv_versions` | Dosya adı, SHA-256, `raw_text` (tam CV metni) | **Yüksek** | Hesap / CV silinene kadar |
| `public.cv_parsed_profiles` | 13 yapılandırılmış alan (`personal_info` dahil) | **Yüksek** | Hesap / CV silinene kadar |
| `public.cv_analyses` | Skorlar, öneriler, `model_used` | Orta | Hesap / CV silinene kadar |
| `public.market_research_runs` | Arama sorgusu, konum, beceri özeti | Düşük | 180 gün veya kullanıcı silene kadar |
| `public.job_listings` | İzinli API'den çekilen ilan özetleri | Düşük | Bağlı araştırma silinene kadar |
| `public.skill_comparisons` | Yetkinlik eşleşme sonuçları | Orta | Bağlı CV / araştırma silinene kadar |
| `public.career_roadmaps` | Kısa/orta/uzun vadeli kariyer planları | Orta | Hesap silinene kadar |
| `public.pdf_reports` | Rapor başlığı, depolama yolu, boyut | **Yüksek** | Hesap / rapor silinene kadar |
| `public.kvkk_consents` | Rıza türü, sürümü, IP adresi, tarih | Orta | İspat yükümlülüğü (hesap silinene kadar / mevzuat) |
| `public.audit_logs` | İşlem türü, kaynak tipi, metadata | Orta | Maks. 730 gün (2 yıl) |
| `career_goals`, `job_applications`, `interview_prep_sessions`, `linkedin_profiles`, `job_match_analyses` | Hedefler, başvurular, mülakat yanıtları, LinkedIn metni, ilan eşleşme | Orta-Yüksek | Hesap silinene kadar |
| Bucket: `cv-uploads` | Orijinal CV dosyaları (PDF/DOCX/görsel) | **Çok Yüksek** | Hesap / CV silinene kadar |
| Bucket: `generated-reports` | Üretilen A4 PDF raporlar | **Yüksek** | Hesap / rapor silinene kadar |

---

## 4. Hukuki Sebepler ve Harici AI Aktarımı Açık Rıza Akışı

CV verisi hiçbir durumda kullanıcıdan habersiz harici LLM API'lerine (`OPENAI_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`) gönderilmez:

```text
[Kullanıcı Analiz İster]
         │
         ▼
1. profiles.kvkk_ai_consent == true
   VE kvkk_consents içinde aktif 'ai_transfer' kaydı var mı?
         │
    ┌────┴────┐
   HAYIR     EVET
    │         │
    ▼         ▼
Yerel Kural   Harici LLM API anahtarı tanımlı mı?
Tabanlı Motor      │
(deterministic) ┌──┴──┐
               HAYIR EVET
                │     │
                ▼     ▼
          Yerel Motor  Seçili LLM API Çağrısı
                       (OpenAI -> Gemini -> Anthropic)
                       + model_used / analysis_mode kaydı
                       + audit_logs kaydı
```

- **Rıza Sürümleme:** Aydınlatma veya aktarım koşulları değiştiğinde `kvkk_consents.version` değeri artırılır ve kullanıcıdan yeniden onay istenir.
- **Şeffaf Geri Çekme:** Kullanıcı Ayarlar / KVKK panelinden `ai_transfer` rızasını kapattığında sistem aynı anda `revoked_at` zaman damgasını işler ve sonraki analizlerde otomatik olarak yerel kural tabanlı motora döner.

---

## 5. RLS, Veritabanı ve Private Storage İzolasyonu

1. **Row Level Security (RLS):** [`supabase/schema.sql`](../supabase/schema.sql) içindeki **17 tablonun tamamında** `ENABLE ROW LEVEL SECURITY` etkindir.
   - Kullanıcılar yalnızca `auth.uid() = user_id` (`profiles` için `auth.uid() = id`) satırlarını okuyabilir, ekleyebilir, güncelleyebilir ve silebilir.
   - Yönetici okuma yetkisi (`SELECT`) `SECURITY DEFINER` olarak tanımlanan `public.is_admin()` yardımcısıyla verilir; böylece `profiles` tablosunda sonsuz özyineleme (infinite recursion) oluşmaz.
2. **Yetki Yükseltme (Privilege Escalation) Koruması:**
   - `handle_new_user()` trigger'ı istemci metadata'sındaki `role` değerini yoksayarak her yeni kullanıcıyı `'user'` rolüyle başlatır.
   - `trg_profiles_prevent_role_escalation` trigger'ı kullanıcıların kendi rolünü `'admin'` yapmasını engeller.
3. **Değişmez Denetim Kayıtları:** `public.audit_logs` üzerinde kullanıcı `UPDATE` politikası `USING (false) WITH CHECK (false)` olarak kapalıdır.
4. **Private Storage Bucket'ları:**
   - `cv-uploads` (maks. 10 MB) ve `generated-reports` (maks. 20 MB) bucket'ları `public = false` olarak oluşturulur.
   - `storage.objects` politikaları `(storage.foldername(name))[1] = auth.uid()::text` koşulunu zorunlu kılar.
   - Dosya indirmeleri herkese açık URL ile değil, yetki kontrolünden geçen kısa ömürlü imzalı URL veya korumalı API üzerinden yapılır.

---

## 6. API Anahtarlarının Sunucu Tarafında Tutulma Garantisi

- **İstemciye ASLA açılmayan değişkenler:** `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`, `JSEARCH_API_KEY`, `JOOBLE_API_KEY`.
- **Kural:** `NEXT_PUBLIC_` öneki **yalnızca** istemcinin güvenle görebileceği `NEXT_PUBLIC_SUPABASE_URL` ve `NEXT_PUBLIC_SUPABASE_ANON_KEY` değişkenlerinde kullanılır.
- **Mimari Zorunluluk:** Tarayıcı tüm analiz, LLM ve piyasa araştırma çağrılarını yalnızca Next.js sunucu tarafı API route'ları üzerinden yürütür; kaynak kodda veya istemci paketinde gizli anahtar gömülmez.
- **Git Güvenliği:** `.env` ve `.env.local` dosyaları versiyon kontrolüne eklenmez; yalnızca boş şablon olan [`.env.example`](../.env.example) paylaşılır.

---

## 7. Veri Saklama, Dışa Aktarma ve Silme Politikası

| İşlem | Teknik Akış |
|---|---|
| **Tekil CV Silme** | Önce `cv-uploads` / `generated-reports` altındaki fiziksel dosyalar Storage API `remove()` ile silinir (yerel modda diskten kaldırılır), ardından `cv_documents` (veya `cv_versions`) silinir. `ON DELETE CASCADE` bağlı ayrıştırma ve analiz kayıtlarını temizler. |
| **Veri Dışa Aktarma (Md. 11)** | Kullanıcının `profiles`, `cv_documents`, `cv_versions`, `cv_parsed_profiles`, `cv_analyses`, `career_roadmaps`, `skill_comparisons`, `kvkk_consents` kayıtları JSON paketi olarak sunulur (`audit_logs`'a kayıt düşülür). |
| **Tam Hesap Silme** | 1) Kullanıcının `{user_id}/*` önekli tüm Storage nesneleri Storage API ile silinir. 2) `supabase.auth.admin.deleteUser(userId)` çağrılır. 3) `ON DELETE CASCADE` sayesinde tüm `public.*` satırları temizlenir. Yerel modda `node:sqlite` satırları ve kullanıcı klasörü diskten kaldırılır. |
| **Periyodik İmha** | Eski piyasa araştırma kayıtları için 180 gün, `audit_logs` için 730 gün (2 yıl) saklama eşiği önerilir. Örnek SQL komutları `supabase/schema.sql` Bölüm 8'de yer almaktadır. |

---

## 8. Güvenlik Olay Müdahale Rehberi (Incident Response)

Olası bir veri sızıntısı, yetkisiz erişim veya API anahtarı ifşası durumunda şu adımlar izlenir:

1. **Tespit ve Sınıflandırma (0–1 Saat):** Etkilenen bileşeni (`frontend/`, `backend/`, Supabase, LLM anahtarı) belirleyin ve `audit_logs` kayıtlarını inceleyin.
2. **Sınırlama / İzolasyon (1–4 Saat):**
   - İfşa edilen tüm API anahtarlarını (`SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`, LLM/Job anahtarları) derhal iptal edip yenileyin (key rotation).
   - Gerekiyorsa şüpheli kullanıcı oturumlarını sonlandırın ve `ALLOWED_ORIGINS` / güvenlik duvarı kurallarını sıkılaştırın.
3. **Kök Neden Analizi ve Düzeltme (4–24 Saat):** Zafiyeti kapatın, RLS ve Storage politikalarını yeniden doğrulayın, etkilenen kayıt/kullanıcı sayısını kesinleştirin.
4. **Yasal Bildirim (En Geç 72 Saat — KVKK Md. 12/5):** Kişisel verilerin kanuni olmayan yollarla başkaları tarafından elde edildiğinin tespiti hâlinde **en geç 72 saat içinde** Kişisel Verileri Koruma Kurulu'na (VERBİS / Kurul bildirim formu) ve makul olan en kısa sürede etkilenen kullanıcılara bildirimde bulunun.
5. **Kapanış ve Önleme:** Olay raporunu arşivleyin, ek izleme/rate-limit kontrollerini devreye alın ve kontrol listesini güncelleyin.
