# CV INTELLIGENCE — Kurulum ve Çalıştırma Rehberi (`KURULUM.md`)

**Hedef Ortam:** Windows 10/11 — **Windows PowerShell 5.1**  
**Son Güncelleme:** 2026-12-19

> **Önemli Windows PowerShell 5.1 Notları:**
> - PowerShell 5.1 içinde `&&` veya `||` **çalışmaz**; komutları `;` ile ayırın.
> - Betik çalıştırma politikası (ExecutionPolicy) engeline takılmamak için `npm` / `npx` yerine **`npm.cmd`** ve **`npx.cmd`** kullanın.

---

## 1. Ön Gereksinimler

Projede doğrulanan çalışma ortamı sürümleri:
- **Node.js:** `v24.19.0` (yerleşik `node:sqlite` modülü destekli)
- **npm:** `11.17.0` (`npm.cmd` / `npx.cmd`)
- **Python:** `3.12.10`
- **Git:** `2.56.1.windows.1`

Sürümleri kontrol etmek için PowerShell'de çalıştırın:

```powershell
node -v; npm.cmd -v; python --version; git --version
```

---

## 2. Proje Dizinine Geçiş ve Ortam Dosyalarını Hazırlama

```powershell
cd "C:\Users\Egoli\Desktop\vektorel yazılım\proje5-cv_project126"
Copy-Item .env.example .env
```

`frontend/` klasörü hazır olduğunda Next.js için aynı şablonu `frontend\.env.local` olarak kopyalayabilirsiniz:

```powershell
Copy-Item .env.example frontend\.env.local
```

Güçlü bir `SESSION_SECRET` üretmek için:

```powershell
[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Max 256 }))
```

Üretilen değeri `.env` ve `frontend\.env.local` içindeki `SESSION_SECRET=` satırına yapıştırın.

> **Hızlı Başlangıç:** Harici hiçbir API anahtarı veya Supabase hesabı girmeden çalıştırmak için `DATA_MODE=auto` (veya `DATA_MODE=local`) bırakmanız yeterlidir. Sistem otomatik olarak `node:sqlite`, yerel dosya deposu ve kural tabanlı analiz motoruyla açılır.

---

## 3. Python Bağımlılıkları ve FastAPI Başlatma (`backend/`)

### 3.1. Bağımlılık Kurulumu
Proje `backend\requirements.txt` dosyası içeriyorsa kurun (sanal ortam önerilir):

```powershell
cd "C:\Users\Egoli\Desktop\vektorel yazılım\proje5-cv_project126\backend"
if (Test-Path "requirements.txt") { python -m pip install -r requirements.txt }
```

*(Temel paketler: `fastapi`, `uvicorn`, `pydantic>=2`, `pillow`, `requests`, `pytest`.)*

### 3.2. FastAPI Sunucusunu Başlatma
Ayrı bir PowerShell penceresinde çalıştırın:

```powershell
cd "C:\Users\Egoli\Desktop\vektorel yazılım\proje5-cv_project126\backend"
python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

> **Not:** `backend/` giriş modülü `app.py` ise `main:app` yerine `app:app` kullanın. Mevcut korunan başlangıç dosyası `backend/model.h5` silinmemeli ve değiştirilmemelidir.

Sağlık kontrolü için yeni bir sekmede:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/health
```

---

## 4. Next.js Uygulamasını Kurma ve Başlatma (`frontend/`)

Yeni bir PowerShell penceresinde çalıştırın:

```powershell
cd "C:\Users\Egoli\Desktop\vektorel yazılım\proje5-cv_project126\frontend"
npm.cmd install
npm.cmd run dev
```

Uygulama varsayılan olarak şu adreste açılır:
- **Arayüz:** `http://localhost:3000`
- **FastAPI Backend:** `http://127.0.0.1:8000`

### Üretim Derlemesi ve Tip Kontrolü

```powershell
cd "C:\Users\Egoli\Desktop\vektorel yazılım\proje5-cv_project126\frontend"
npx.cmd tsc --noEmit; if ($LASTEXITCODE -eq 0) { npm.cmd run build }
```

---

## 5. İsteğe Bağlı: Supabase PostgreSQL ve Private Storage Kurulumu

Yerel `node:sqlite` yerine bulut Supabase kullanmak isterseniz:

1. [Supabase](https://supabase.com/) üzerinde yeni bir proje oluşturun.
2. Sol menüden **SQL Editor** ekranını açın.
3. [`supabase/schema.sql`](../supabase/schema.sql) dosyasının tüm içeriğini yapıştırıp **Run** butonuna tıklayın.
   - Betik; tüm çekirdek ve Bölüm 11 tablolarını, indeksleri, `handle_new_user()` ve `updated_at` trigger'larını, tüm `ENABLE ROW LEVEL SECURITY` politikalarını ve private `cv-uploads` / `generated-reports` Storage bucket'larını idempotent olarak oluşturur.
4. **Project Settings > API** sayfasından değerleri kopyalayıp `.env` ve `frontend\.env.local` dosyalarına girin:
   - `DATA_MODE=supabase` (veya `auto`)
   - `NEXT_PUBLIC_SUPABASE_URL=...`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY=...`
   - `SUPABASE_SERVICE_ROLE_KEY=...` *(Yalnızca sunucu tarafı — ASLA `NEXT_PUBLIC_` eklemeyin!)*
5. **Authentication > Users** bölümünden ilk kullanıcınızı oluşturun. Yönetici (admin) yetkisi vermek isterseniz SQL Editor'de şu komutu çalıştırın:
   ```sql
   UPDATE public.profiles SET role = 'admin' WHERE id = '<KULLANICI_UUID>';
   ```

---

## 6. İsteğe Bağlı: LLM ve İş İlanı API Anahtarları

Tüm anahtarlar sunucu tarafında okunur. Tanımlı olmayan her anahtar için sistem hata vermeden şeffaf fallback moduna geçer.

| Değişkenler | Amaç | Sağlayıcı |
|---|---|---|
| `OPENAI_API_KEY`, `OPENAI_MODEL` | Öncelik 1 AI analiz ve çıkarım (varsayılan `gpt-4o-mini`) | OpenAI |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Öncelik 2 AI analiz (varsayılan `gemini-2.0-flash`) | Google AI Studio |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | Öncelik 3 AI analiz (varsayılan `claude-3-5-sonnet-latest`) | Anthropic |
| `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`, `ADZUNA_COUNTRY` | Resmi iş ilanı araması (varsayılan ülke `gb`) | Adzuna Developer |
| `JSEARCH_API_KEY` | İş ilanı toplama API'si | RapidAPI JSearch |
| `JOOBLE_API_KEY` | Küresel iş ilanı API'si | Jooble API |

> **KVKK Hatırlatması:** `OPENAI_API_KEY`, `GEMINI_API_KEY` veya `ANTHROPIC_API_KEY` tanımlı olsa bile kullanıcı açık rıza (`kvkk_ai_consent`) vermediği sürece CV verisi harici API'lere gönderilmez.

---

## 7. Sorun Giderme (Troubleshooting)

| Sorun | Olası Neden | Çözüm |
|---|---|---|
| `npm.ps1 cannot be loaded because running scripts is disabled` | PowerShell ExecutionPolicy kısıtı | `npm` yerine **`npm.cmd`**, `npx` yerine **`npx.cmd`** kullanın. |
| `&& is not a valid statement separator` | PowerShell 5.1 sözdizimi | Komutları `;` ile ayırın. |
| `Port 8000` veya `3000` zaten kullanımda | Önceki süreç açık kalmış | `Get-NetTCPConnection -LocalPort 8000 -ErrorAction SilentlyContinue \| Select-Object OwningProcess` ile PID'yi bulup kapatın. |
| CORS hatası (`ALLOWED_ORIGINS`) | Frontend farklı host/port üzerinde | `.env` içindeki `ALLOWED_ORIGINS` listesine kullanılan origin'i (ör. `http://localhost:3001`) ekleyip FastAPI'yi yeniden başlatın. |
| Supabase bağlantı hatası veya tablo bulunamadı | `schema.sql` çalıştırılmadı veya anahtar eksik | `supabase/schema.sql` dosyasını SQL Editor'de çalıştırın veya hızlı yerel kullanım için `DATA_MODE=local` ayarlayın. |
| OCR gerektiren taranmış PDF boş dönüyor | Sistemde Tesseract OCR kurulu değil | Metin tabanlı PDF/DOCX yükleyin veya Windows için Tesseract OCR (`tur` + `eng` dil paketleri) kurup `PATH`'e ekleyin. |
| `node:sqlite` deneysel uyarı mesajı | Node.js sürüm bildirimi | `v24.19.0` sürümünde normaldir; uygulamanın çalışmasını engellemez. |
| LLM kullanılmıyor / `rule_based` görünüyor | API anahtarı boş veya KVKK AI onayı kapalı | `.env.local` anahtarını kontrol edin ve uygulama içi Ayarlar / KVKK ekranından harici AI açık rızasını etkinleştirin. |

---

## 8. Testlerin Çalıştırılması

Backend birim testleri:

```powershell
cd "C:\Users\Egoli\Desktop\vektorel yazılım\proje5-cv_project126\backend"
python -m pytest
```
