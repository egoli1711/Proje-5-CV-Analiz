-- =============================================================================
-- CV INTELLIGENCE — Supabase PostgreSQL + RLS + Private Storage Şeması
-- =============================================================================
-- Sürüm       : 1.0.0
-- Tarih       : 2026-12-19
-- Mimari      : Next.js App Router (frontend/) + Python FastAPI (backend/)
--               + Supabase PostgreSQL / Storage
--               (Bulut ortam değişkenleri tanımlı değilse yerel node:sqlite +
--                yerel dosya deposu yedeği kullanılır; bkz. DATA_MODE=auto)
--
-- Çalıştırma  : Supabase Dashboard > SQL Editor içine yapıştırıp çalıştırın.
--               Betik idempotent olarak tasarlanmıştır (tekrar çalıştırılabilir).
-- Güvenlik    : Tüm tablolarda Row Level Security (RLS) etkindir.
--               Tüm depolama bucket'ları private (gizli) olarak oluşturulur.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. EKLENTİLER (Extensions)
-- -----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 2. YARDIMCI FONKSİYONLAR (Trigger & RLS Helpers)
-- -----------------------------------------------------------------------------

-- updated_at sütununu otomatik güncelleyen trigger fonksiyonu
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    NEW.updated_at = timezone('utc', now());
    RETURN NEW;
END;
$$;

-- Yeni auth.users kaydı açıldığında public.profiles satırını otomatik oluşturur.
-- Güvenlik: İstemci metadata'sından gelen "role" bilgisine ASLA güvenilmez;
--           her yeni kullanıcı zorunlu olarak 'user' rolüyle başlar.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_full_name text;
BEGIN
    v_full_name := NULLIF(
        btrim(
            COALESCE(
                NEW.raw_user_meta_data ->> 'full_name',
                NEW.raw_user_meta_data ->> 'name',
                split_part(COALESCE(NEW.email, ''), '@', 1)
            )
        ),
        ''
    );

    INSERT INTO public.profiles (id, full_name, role, kvkk_ai_consent)
    VALUES (NEW.id, v_full_name, 'user', false)
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
END;
$$;

-- =============================================================================
-- 3. ÇEKİRDEK TABLOLAR (Core Tables)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 3.1. public.profiles — Kullanıcı profilleri (auth.users ile 1:1 bağlı)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name text,
    role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    profession text,
    target_role text,
    kvkk_ai_consent boolean NOT NULL DEFAULT false,
    kvkk_consent_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
    updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.profiles IS 'Kullanıcı profil bilgileri ve KVKK harici AI aktarım onayı özeti.';
COMMENT ON COLUMN public.profiles.role IS 'Yetki rolü (user | admin). İstemci tarafından değiştirilemez.';
COMMENT ON COLUMN public.profiles.kvkk_ai_consent IS 'Harici LLM API servislerine CV metni gönderimi için açık rıza durumu.';

-- RLS özyinelemesini (infinite recursion) önlemek için SECURITY DEFINER yardımcı.
-- profiles tablosuna yönelik admin SELECT politikaları bu fonksiyonu kullanır.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role = 'admin'
    );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

-- Standart kullanıcıların kendi role değerini 'admin' olarak yükseltmesini engeller.
CREATE OR REPLACE FUNCTION public.prevent_profile_role_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
        IF COALESCE(auth.role(), '') <> 'service_role' AND NOT public.is_admin() THEN
            RAISE EXCEPTION 'Güvenlik ihlali: Kullanıcı rolü yalnızca yönetici veya service_role tarafından değiştirilebilir.'
                USING ERRCODE = '42501';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_profiles_prevent_role_escalation ON public.profiles;
CREATE TRIGGER trg_profiles_prevent_role_escalation
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_profile_role_escalation();

-- -----------------------------------------------------------------------------
-- 3.2. public.cv_documents — Kullanıcıya ait ana CV doküman kayıtları
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cv_documents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title text NOT NULL DEFAULT 'Özgeçmiş',
    current_version_id uuid,
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
    updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.cv_documents IS 'Mantıksal CV dokümanı; her doküman birden fazla sürüm (cv_versions) içerebilir.';

DROP TRIGGER IF EXISTS trg_cv_documents_updated_at ON public.cv_documents;
CREATE TRIGGER trg_cv_documents_updated_at
    BEFORE UPDATE ON public.cv_documents
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3.3. public.cv_versions — Yüklenen CV dosyalarının sürüm geçmişi
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cv_versions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id uuid NOT NULL REFERENCES public.cv_documents(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    version_number integer NOT NULL CHECK (version_number >= 1),
    file_name text NOT NULL,
    storage_path text NOT NULL,
    file_size_bytes bigint NOT NULL CHECK (file_size_bytes >= 0),
    mime_type text NOT NULL,
    sha256_hash text NOT NULL,
    extraction_method text NOT NULL DEFAULT 'pypdf',
    ocr_used boolean NOT NULL DEFAULT false,
    page_count integer NOT NULL DEFAULT 1 CHECK (page_count >= 0),
    raw_text text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_cv_versions_doc_num UNIQUE (document_id, version_number)
);

COMMENT ON TABLE public.cv_versions IS 'Yüklenen her CV dosyasının değiştirilemez sürüm metadata''sı ve çıkarılan ham metni.';
COMMENT ON COLUMN public.cv_versions.storage_path IS 'cv-uploads bucket içindeki nesne yolu: {user_id}/{document_id}/{version_id}_{filename}';
COMMENT ON COLUMN public.cv_versions.sha256_hash IS 'Dosya bütünlüğü ve tekilleştirme için SHA-256 özeti.';

-- Döngüsel yabancı anahtarı (cv_documents.current_version_id -> cv_versions.id) güvenli biçimde ekle
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_cv_documents_current_version'
    ) THEN
        ALTER TABLE public.cv_documents
            ADD CONSTRAINT fk_cv_documents_current_version
            FOREIGN KEY (current_version_id)
            REFERENCES public.cv_versions(id)
            ON DELETE SET NULL;
    END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 3.4. public.cv_parsed_profiles — Yapılandırılmış 13 alanlı CV ayrıştırma sonucu
-- -----------------------------------------------------------------------------
-- 13 Standart CV Alanı:
--   1. personal_info          (Kişisel ve iletişim bilgileri)
--   2. professional_title     (Mesleki ünvan)
--   3. summary                (Özet / kariyer hedefi)
--   4. total_experience_years (Toplam deneyim yılı)
--   5. education              (Eğitim geçmişi)
--   6. work_experience        (İş deneyimleri)
--   7. technical_skills       (Teknik yetkinlikler)
--   8. soft_skills            (Sosyal / davranışsal yetkinlikler)
--   9. languages              (Yabancı diller)
--  10. certifications         (Sertifikalar ve kurslar)
--  11. projects               (Projeler)
--  12. publications_awards    (Yayınlar, ödüller ve başarılar)
--  13. references_and_extras  (Referanslar, gönüllülük ve ek bilgiler)
CREATE TABLE IF NOT EXISTS public.cv_parsed_profiles (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    version_id uuid NOT NULL UNIQUE REFERENCES public.cv_versions(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

    -- 13 yapılandırılmış CV alanı
    personal_info jsonb NOT NULL DEFAULT '{}'::jsonb,
    professional_title text,
    summary text,
    total_experience_years numeric(4,1) CHECK (total_experience_years IS NULL OR total_experience_years >= 0),
    education jsonb NOT NULL DEFAULT '[]'::jsonb,
    work_experience jsonb NOT NULL DEFAULT '[]'::jsonb,
    technical_skills jsonb NOT NULL DEFAULT '[]'::jsonb,
    soft_skills jsonb NOT NULL DEFAULT '[]'::jsonb,
    languages jsonb NOT NULL DEFAULT '[]'::jsonb,
    certifications jsonb NOT NULL DEFAULT '[]'::jsonb,
    projects jsonb NOT NULL DEFAULT '[]'::jsonb,
    publications_awards jsonb NOT NULL DEFAULT '[]'::jsonb,
    references_and_extras jsonb NOT NULL DEFAULT '{}'::jsonb,

    -- Güven skoru ve kullanıcı doğrulama durumu
    field_confidence jsonb NOT NULL DEFAULT '{}'::jsonb,
    missing_fields jsonb NOT NULL DEFAULT '[]'::jsonb,
    uncertain_fields jsonb NOT NULL DEFAULT '[]'::jsonb,
    user_confirmed boolean NOT NULL DEFAULT false,
    confirmed_at timestamptz,
    updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.cv_parsed_profiles IS 'Her CV sürümü için çıkarılan ve kullanıcı tarafından onaylanabilen 13 alanlı yapılandırılmış profil.';

DROP TRIGGER IF EXISTS trg_cv_parsed_profiles_updated_at ON public.cv_parsed_profiles;
CREATE TRIGGER trg_cv_parsed_profiles_updated_at
    BEFORE UPDATE ON public.cv_parsed_profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3.5. public.cv_analyses — Yapay zeka / kural tabanlı CV analiz sonuçları
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cv_analyses (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    version_id uuid NOT NULL REFERENCES public.cv_versions(id) ON DELETE CASCADE,
    analysis_mode text NOT NULL DEFAULT 'rule_based'
        CHECK (analysis_mode IN ('llm', 'hybrid', 'rule_based', 'legacy_local')),
    model_used text NOT NULL DEFAULT 'deterministic-v1',
    career_fit_score numeric(5,2) NOT NULL CHECK (career_fit_score BETWEEN 0 AND 100),
    cv_quality_score numeric(5,2) NOT NULL CHECK (cv_quality_score BETWEEN 0 AND 100),
    technical_score numeric(5,2) NOT NULL CHECK (technical_score BETWEEN 0 AND 100),
    market_competitiveness_score numeric(5,2) NOT NULL CHECK (market_competitiveness_score BETWEEN 0 AND 100),
    growth_potential_score numeric(5,2) NOT NULL CHECK (growth_potential_score BETWEEN 0 AND 100),
    ats_score numeric(5,2) NOT NULL CHECK (ats_score BETWEEN 0 AND 100),
    experience_level text,
    result_json jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.cv_analyses IS 'CV sürümlerinin çok boyutlu skorları, güçlü/gelişime açık yönleri ve kullanılan model şeffaflığı.';

-- -----------------------------------------------------------------------------
-- 3.6. public.market_research_runs — Piyasa araştırması çalıştırma kayıtları
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.market_research_runs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    version_id uuid REFERENCES public.cv_versions(id) ON DELETE SET NULL,
    query text NOT NULL,
    location text,
    data_sufficiency text NOT NULL DEFAULT 'limited'
        CHECK (data_sufficiency IN ('sufficient', 'limited', 'insufficient')),
    sufficiency_note text,
    sources_queried jsonb NOT NULL DEFAULT '[]'::jsonb,
    top_demanded_skills jsonb NOT NULL DEFAULT '[]'::jsonb,
    official_board_links jsonb NOT NULL DEFAULT '[]'::jsonb,
    fetched_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.market_research_runs IS 'Resmi API''ler (Adzuna, JSearch, Jooble) ile yürütülen uyumlu piyasa araştırma oturumları.';

-- -----------------------------------------------------------------------------
-- 3.7. public.job_listings — Piyasa araştırmasından elde edilen iş ilanları
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.job_listings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    research_run_id uuid NOT NULL REFERENCES public.market_research_runs(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title text NOT NULL,
    company text,
    city text,
    work_mode text,
    required_experience text,
    required_skills jsonb NOT NULL DEFAULT '[]'::jsonb,
    education_requirement text,
    certificate_expectations text,
    posted_at timestamptz,
    days_ago integer CHECK (days_ago IS NULL OR days_ago >= 0),
    is_recent boolean NOT NULL DEFAULT false,
    source text NOT NULL,
    url text
);

COMMENT ON TABLE public.job_listings IS 'İzinli iş ilanı API''lerinden çekilen ve araştırma oturumuna bağlanan ilan özetleri.';

-- -----------------------------------------------------------------------------
-- 3.8. public.skill_comparisons — CV ile piyasa talebi yetkinlik karşılaştırması
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.skill_comparisons (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    version_id uuid NOT NULL REFERENCES public.cv_versions(id) ON DELETE CASCADE,
    research_run_id uuid NOT NULL REFERENCES public.market_research_runs(id) ON DELETE CASCADE,
    match_score numeric(5,2) NOT NULL CHECK (match_score BETWEEN 0 AND 100),
    result_json jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.skill_comparisons IS 'Adayın CV yetkinlikleri ile seçili piyasa araştırmasındaki beceri taleplerinin eşleşme sonucu.';

-- -----------------------------------------------------------------------------
-- 3.9. public.career_roadmaps — Kısa, orta ve uzun vadeli kariyer yol haritaları
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.career_roadmaps (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    version_id uuid REFERENCES public.cv_versions(id) ON DELETE SET NULL,
    analysis_id uuid REFERENCES public.cv_analyses(id) ON DELETE SET NULL,
    target_role text NOT NULL,
    short_term jsonb NOT NULL DEFAULT '[]'::jsonb,
    mid_term jsonb NOT NULL DEFAULT '[]'::jsonb,
    long_term jsonb NOT NULL DEFAULT '[]'::jsonb,
    created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
    updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.career_roadmaps IS 'Hedef role göre oluşturulmuş kısa/orta/uzun vadeli aksiyon ve gelişim planları.';

DROP TRIGGER IF EXISTS trg_career_roadmaps_updated_at ON public.career_roadmaps;
CREATE TRIGGER trg_career_roadmaps_updated_at
    BEFORE UPDATE ON public.career_roadmaps
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3.10. public.pdf_reports — Üretilen A4 PDF rapor kayıtları
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pdf_reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    version_id uuid REFERENCES public.cv_versions(id) ON DELETE SET NULL,
    analysis_id uuid REFERENCES public.cv_analyses(id) ON DELETE SET NULL,
    research_run_id uuid REFERENCES public.market_research_runs(id) ON DELETE SET NULL,
    title text NOT NULL,
    storage_path text NOT NULL,
    file_size_bytes bigint NOT NULL DEFAULT 0 CHECK (file_size_bytes >= 0),
    page_count integer NOT NULL DEFAULT 1 CHECK (page_count >= 1),
    created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.pdf_reports IS 'generated-reports private bucket içinde saklanan A4 Türkçe PDF analiz raporları.';

-- -----------------------------------------------------------------------------
-- 3.11. public.kvkk_consents — KVKK 6698 açık rıza kayıtları
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kvkk_consents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    consent_type text NOT NULL
        CHECK (consent_type IN ('data_processing', 'ai_transfer', 'market_matching')),
    granted boolean NOT NULL DEFAULT false,
    version text NOT NULL DEFAULT '1.0',
    ip_address inet,
    granted_at timestamptz,
    revoked_at timestamptz
);

COMMENT ON TABLE public.kvkk_consents IS 'Veri işleme, harici AI API aktarımı ve piyasa eşleştirme için sürümlü açık rıza geçmişi.';

-- -----------------------------------------------------------------------------
-- 3.12. public.audit_logs — Güvenlik ve işlem denetim günlükleri
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
    action text NOT NULL,
    resource_type text NOT NULL,
    resource_id text,
    metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.audit_logs IS 'Kullanıcı veri erişimi, dışa aktarma, rıza ve silme işlemlerinin denetim kayıtları.';

-- =============================================================================
-- 4. GENİŞLETİLEBİLİR GELECEK MODÜL TABLOLARI (Bölüm 11 Roadmap)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 4.1. public.career_goals — Kişisel kariyer hedefleri ve ilerleme takibi
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.career_goals (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    roadmap_id uuid REFERENCES public.career_roadmaps(id) ON DELETE SET NULL,
    title text NOT NULL,
    category text NOT NULL DEFAULT 'skill'
        CHECK (category IN ('skill', 'certification', 'role_transition', 'project', 'education', 'other')),
    status text NOT NULL DEFAULT 'planned'
        CHECK (status IN ('planned', 'in_progress', 'completed', 'paused')),
    priority text NOT NULL DEFAULT 'medium'
        CHECK (priority IN ('low', 'medium', 'high')),
    progress_percent integer NOT NULL DEFAULT 0 CHECK (progress_percent BETWEEN 0 AND 100),
    target_date date,
    notes text,
    created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
    updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.career_goals IS 'Bölüm 11 modülü: Kariyer hedefleri, kilometre taşları ve tamamlanma yüzdesi takibi.';

DROP TRIGGER IF EXISTS trg_career_goals_updated_at ON public.career_goals;
CREATE TRIGGER trg_career_goals_updated_at
    BEFORE UPDATE ON public.career_goals
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4.2. public.job_applications — İş başvurusu takip panosu (ATS Tracker)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.job_applications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    version_id uuid REFERENCES public.cv_versions(id) ON DELETE SET NULL,
    job_listing_id uuid REFERENCES public.job_listings(id) ON DELETE SET NULL,
    company text NOT NULL,
    role_title text NOT NULL,
    location text,
    work_mode text,
    job_url text,
    status text NOT NULL DEFAULT 'saved'
        CHECK (status IN ('saved', 'applied', 'screening', 'interview', 'offer', 'rejected', 'withdrawn')),
    applied_at timestamptz,
    follow_up_date date,
    salary_expectation text,
    notes text,
    created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
    updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.job_applications IS 'Bölüm 11 modülü: Kullanıcıya özel iş başvurusu yaşam döngüsü takibi.';

DROP TRIGGER IF EXISTS trg_job_applications_updated_at ON public.job_applications;
CREATE TRIGGER trg_job_applications_updated_at
    BEFORE UPDATE ON public.job_applications
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4.3. public.interview_prep_sessions — Mülakat hazırlık ve prova oturumları
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.interview_prep_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    version_id uuid REFERENCES public.cv_versions(id) ON DELETE SET NULL,
    application_id uuid REFERENCES public.job_applications(id) ON DELETE SET NULL,
    target_role text NOT NULL,
    interview_type text NOT NULL DEFAULT 'mixed'
        CHECK (interview_type IN ('technical', 'behavioral', 'hr', 'case_study', 'mixed')),
    questions_json jsonb NOT NULL DEFAULT '[]'::jsonb,
    answers_json jsonb NOT NULL DEFAULT '[]'::jsonb,
    feedback_json jsonb NOT NULL DEFAULT '{}'::jsonb,
    overall_score numeric(5,2) CHECK (overall_score IS NULL OR overall_score BETWEEN 0 AND 100),
    model_used text,
    created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
    updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.interview_prep_sessions IS 'Bölüm 11 modülü: Role ve CV''ye özel mülakat soruları, yanıt değerlendirme ve prova geçmişi.';

DROP TRIGGER IF EXISTS trg_interview_prep_sessions_updated_at ON public.interview_prep_sessions;
CREATE TRIGGER trg_interview_prep_sessions_updated_at
    BEFORE UPDATE ON public.interview_prep_sessions
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4.4. public.linkedin_profiles — LinkedIn profil optimizasyonu ve eşleme
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.linkedin_profiles (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    version_id uuid REFERENCES public.cv_versions(id) ON DELETE SET NULL,
    profile_url text,
    headline text,
    about_summary text,
    raw_sections jsonb NOT NULL DEFAULT '{}'::jsonb,
    optimization_suggestions jsonb NOT NULL DEFAULT '{}'::jsonb,
    consistency_score numeric(5,2) CHECK (consistency_score IS NULL OR consistency_score BETWEEN 0 AND 100),
    created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
    updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.linkedin_profiles IS 'Bölüm 11 modülü: Kullanıcı tarafından yüklenen/yapıştırılan LinkedIn içeriği ve CV tutarlılık analizi.';

DROP TRIGGER IF EXISTS trg_linkedin_profiles_updated_at ON public.linkedin_profiles;
CREATE TRIGGER trg_linkedin_profiles_updated_at
    BEFORE UPDATE ON public.linkedin_profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4.5. public.job_match_analyses — Tekil iş ilanı metni ile CV eşleşme analizi
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.job_match_analyses (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    version_id uuid NOT NULL REFERENCES public.cv_versions(id) ON DELETE CASCADE,
    job_listing_id uuid REFERENCES public.job_listings(id) ON DELETE SET NULL,
    job_title text NOT NULL,
    company text,
    job_description_text text NOT NULL,
    match_score numeric(5,2) NOT NULL CHECK (match_score BETWEEN 0 AND 100),
    matched_skills jsonb NOT NULL DEFAULT '[]'::jsonb,
    missing_skills jsonb NOT NULL DEFAULT '[]'::jsonb,
    ats_keyword_gaps jsonb NOT NULL DEFAULT '[]'::jsonb,
    tailoring_suggestions jsonb NOT NULL DEFAULT '[]'::jsonb,
    model_used text,
    created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.job_match_analyses IS 'Bölüm 11 modülü: Belirli bir ilan metnine karşı CV uyumu ve ATS anahtar kelime boşluk analizi.';

-- =============================================================================
-- 5. PERFORMANS İNDEKSLERİ (Indexes)
-- =============================================================================

-- profiles
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);

-- cv_documents
CREATE INDEX IF NOT EXISTS idx_cv_documents_user_id ON public.cv_documents(user_id);
CREATE INDEX IF NOT EXISTS idx_cv_documents_user_active ON public.cv_documents(user_id, is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_cv_documents_updated_at ON public.cv_documents(updated_at DESC);

-- cv_versions
CREATE INDEX IF NOT EXISTS idx_cv_versions_document_id ON public.cv_versions(document_id);
CREATE INDEX IF NOT EXISTS idx_cv_versions_user_id ON public.cv_versions(user_id);
CREATE INDEX IF NOT EXISTS idx_cv_versions_sha256 ON public.cv_versions(user_id, sha256_hash);
CREATE INDEX IF NOT EXISTS idx_cv_versions_created_at ON public.cv_versions(created_at DESC);

-- cv_parsed_profiles
CREATE INDEX IF NOT EXISTS idx_cv_parsed_profiles_user_id ON public.cv_parsed_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_cv_parsed_profiles_version_id ON public.cv_parsed_profiles(version_id);
CREATE INDEX IF NOT EXISTS idx_cv_parsed_profiles_tech_skills_gin ON public.cv_parsed_profiles USING gin (technical_skills);

-- cv_analyses
CREATE INDEX IF NOT EXISTS idx_cv_analyses_user_id ON public.cv_analyses(user_id);
CREATE INDEX IF NOT EXISTS idx_cv_analyses_version_id ON public.cv_analyses(version_id);
CREATE INDEX IF NOT EXISTS idx_cv_analyses_user_created ON public.cv_analyses(user_id, created_at DESC);

-- market_research_runs
CREATE INDEX IF NOT EXISTS idx_market_research_user_id ON public.market_research_runs(user_id);
CREATE INDEX IF NOT EXISTS idx_market_research_version_id ON public.market_research_runs(version_id);
CREATE INDEX IF NOT EXISTS idx_market_research_fetched_at ON public.market_research_runs(fetched_at DESC);

-- job_listings
CREATE INDEX IF NOT EXISTS idx_job_listings_run_id ON public.job_listings(research_run_id);
CREATE INDEX IF NOT EXISTS idx_job_listings_user_id ON public.job_listings(user_id);
CREATE INDEX IF NOT EXISTS idx_job_listings_recent ON public.job_listings(research_run_id, is_recent) WHERE is_recent = true;
CREATE INDEX IF NOT EXISTS idx_job_listings_skills_gin ON public.job_listings USING gin (required_skills);

-- skill_comparisons
CREATE INDEX IF NOT EXISTS idx_skill_comparisons_user_id ON public.skill_comparisons(user_id);
CREATE INDEX IF NOT EXISTS idx_skill_comparisons_version_id ON public.skill_comparisons(version_id);
CREATE INDEX IF NOT EXISTS idx_skill_comparisons_run_id ON public.skill_comparisons(research_run_id);

-- career_roadmaps
CREATE INDEX IF NOT EXISTS idx_career_roadmaps_user_id ON public.career_roadmaps(user_id);
CREATE INDEX IF NOT EXISTS idx_career_roadmaps_version_id ON public.career_roadmaps(version_id);
CREATE INDEX IF NOT EXISTS idx_career_roadmaps_analysis_id ON public.career_roadmaps(analysis_id);

-- pdf_reports
CREATE INDEX IF NOT EXISTS idx_pdf_reports_user_id ON public.pdf_reports(user_id);
CREATE INDEX IF NOT EXISTS idx_pdf_reports_version_id ON public.pdf_reports(version_id);
CREATE INDEX IF NOT EXISTS idx_pdf_reports_created_at ON public.pdf_reports(user_id, created_at DESC);

-- kvkk_consents
CREATE INDEX IF NOT EXISTS idx_kvkk_consents_user_type ON public.kvkk_consents(user_id, consent_type, granted_at DESC);

-- audit_logs
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_created ON public.audit_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_resource ON public.audit_logs(resource_type, resource_id);

-- Genişletilebilir tablolar
CREATE INDEX IF NOT EXISTS idx_career_goals_user_status ON public.career_goals(user_id, status);
CREATE INDEX IF NOT EXISTS idx_career_goals_roadmap_id ON public.career_goals(roadmap_id);

CREATE INDEX IF NOT EXISTS idx_job_applications_user_status ON public.job_applications(user_id, status);
CREATE INDEX IF NOT EXISTS idx_job_applications_listing_id ON public.job_applications(job_listing_id);

CREATE INDEX IF NOT EXISTS idx_interview_prep_user_created ON public.interview_prep_sessions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_interview_prep_application_id ON public.interview_prep_sessions(application_id);

CREATE INDEX IF NOT EXISTS idx_linkedin_profiles_user_id ON public.linkedin_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_job_match_analyses_user_version ON public.job_match_analyses(user_id, version_id);

-- =============================================================================
-- 6. ROW LEVEL SECURITY (RLS) ETKİNLEŞTİRME VE POLİTİKALAR
-- =============================================================================
-- Tüm tablolarda RLS zorunlu olarak etkindir.
-- Kullanıcılar yalnızca auth.uid() = user_id (profiles için id) kayıtlarına
-- erişebilir. Yöneticiler public.is_admin() ile yalnızca okuma (SELECT) yetkisi
-- alır; özyineleme riski SECURITY DEFINER fonksiyonu ile ortadan kaldırılmıştır.

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cv_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cv_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cv_parsed_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cv_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_research_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skill_comparisons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.career_roadmaps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pdf_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kvkk_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.career_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interview_prep_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.linkedin_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_match_analyses ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 6.1. profiles politikaları (auth.uid() = id)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own ON public.profiles
    FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS profiles_select_admin ON public.profiles;
CREATE POLICY profiles_select_admin ON public.profiles
    FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS profiles_insert_own ON public.profiles;
CREATE POLICY profiles_insert_own ON public.profiles
    FOR INSERT WITH CHECK (auth.uid() = id AND role = 'user');

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles
    FOR UPDATE
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS profiles_delete_own ON public.profiles;
CREATE POLICY profiles_delete_own ON public.profiles
    FOR DELETE USING (auth.uid() = id);

-- -----------------------------------------------------------------------------
-- 6.2. cv_documents politikaları
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS cv_documents_select_own ON public.cv_documents;
CREATE POLICY cv_documents_select_own ON public.cv_documents
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS cv_documents_select_admin ON public.cv_documents;
CREATE POLICY cv_documents_select_admin ON public.cv_documents
    FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS cv_documents_insert_own ON public.cv_documents;
CREATE POLICY cv_documents_insert_own ON public.cv_documents
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS cv_documents_update_own ON public.cv_documents;
CREATE POLICY cv_documents_update_own ON public.cv_documents
    FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS cv_documents_delete_own ON public.cv_documents;
CREATE POLICY cv_documents_delete_own ON public.cv_documents
    FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 6.3. cv_versions politikaları
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS cv_versions_select_own ON public.cv_versions;
CREATE POLICY cv_versions_select_own ON public.cv_versions
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS cv_versions_select_admin ON public.cv_versions;
CREATE POLICY cv_versions_select_admin ON public.cv_versions
    FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS cv_versions_insert_own ON public.cv_versions;
CREATE POLICY cv_versions_insert_own ON public.cv_versions
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS cv_versions_update_own ON public.cv_versions;
CREATE POLICY cv_versions_update_own ON public.cv_versions
    FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS cv_versions_delete_own ON public.cv_versions;
CREATE POLICY cv_versions_delete_own ON public.cv_versions
    FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 6.4. cv_parsed_profiles politikaları
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS cv_parsed_profiles_select_own ON public.cv_parsed_profiles;
CREATE POLICY cv_parsed_profiles_select_own ON public.cv_parsed_profiles
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS cv_parsed_profiles_select_admin ON public.cv_parsed_profiles;
CREATE POLICY cv_parsed_profiles_select_admin ON public.cv_parsed_profiles
    FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS cv_parsed_profiles_insert_own ON public.cv_parsed_profiles;
CREATE POLICY cv_parsed_profiles_insert_own ON public.cv_parsed_profiles
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS cv_parsed_profiles_update_own ON public.cv_parsed_profiles;
CREATE POLICY cv_parsed_profiles_update_own ON public.cv_parsed_profiles
    FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS cv_parsed_profiles_delete_own ON public.cv_parsed_profiles;
CREATE POLICY cv_parsed_profiles_delete_own ON public.cv_parsed_profiles
    FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 6.5. cv_analyses politikaları
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS cv_analyses_select_own ON public.cv_analyses;
CREATE POLICY cv_analyses_select_own ON public.cv_analyses
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS cv_analyses_select_admin ON public.cv_analyses;
CREATE POLICY cv_analyses_select_admin ON public.cv_analyses
    FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS cv_analyses_insert_own ON public.cv_analyses;
CREATE POLICY cv_analyses_insert_own ON public.cv_analyses
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS cv_analyses_update_own ON public.cv_analyses;
CREATE POLICY cv_analyses_update_own ON public.cv_analyses
    FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS cv_analyses_delete_own ON public.cv_analyses;
CREATE POLICY cv_analyses_delete_own ON public.cv_analyses
    FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 6.6. market_research_runs politikaları
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS market_research_runs_select_own ON public.market_research_runs;
CREATE POLICY market_research_runs_select_own ON public.market_research_runs
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS market_research_runs_select_admin ON public.market_research_runs;
CREATE POLICY market_research_runs_select_admin ON public.market_research_runs
    FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS market_research_runs_insert_own ON public.market_research_runs;
CREATE POLICY market_research_runs_insert_own ON public.market_research_runs
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS market_research_runs_update_own ON public.market_research_runs;
CREATE POLICY market_research_runs_update_own ON public.market_research_runs
    FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS market_research_runs_delete_own ON public.market_research_runs;
CREATE POLICY market_research_runs_delete_own ON public.market_research_runs
    FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 6.7. job_listings politikaları
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS job_listings_select_own ON public.job_listings;
CREATE POLICY job_listings_select_own ON public.job_listings
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS job_listings_select_admin ON public.job_listings;
CREATE POLICY job_listings_select_admin ON public.job_listings
    FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS job_listings_insert_own ON public.job_listings;
CREATE POLICY job_listings_insert_own ON public.job_listings
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS job_listings_update_own ON public.job_listings;
CREATE POLICY job_listings_update_own ON public.job_listings
    FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS job_listings_delete_own ON public.job_listings;
CREATE POLICY job_listings_delete_own ON public.job_listings
    FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 6.8. skill_comparisons politikaları
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS skill_comparisons_select_own ON public.skill_comparisons;
CREATE POLICY skill_comparisons_select_own ON public.skill_comparisons
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS skill_comparisons_select_admin ON public.skill_comparisons;
CREATE POLICY skill_comparisons_select_admin ON public.skill_comparisons
    FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS skill_comparisons_insert_own ON public.skill_comparisons;
CREATE POLICY skill_comparisons_insert_own ON public.skill_comparisons
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS skill_comparisons_update_own ON public.skill_comparisons;
CREATE POLICY skill_comparisons_update_own ON public.skill_comparisons
    FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS skill_comparisons_delete_own ON public.skill_comparisons;
CREATE POLICY skill_comparisons_delete_own ON public.skill_comparisons
    FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 6.9. career_roadmaps politikaları
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS career_roadmaps_select_own ON public.career_roadmaps;
CREATE POLICY career_roadmaps_select_own ON public.career_roadmaps
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS career_roadmaps_select_admin ON public.career_roadmaps;
CREATE POLICY career_roadmaps_select_admin ON public.career_roadmaps
    FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS career_roadmaps_insert_own ON public.career_roadmaps;
CREATE POLICY career_roadmaps_insert_own ON public.career_roadmaps
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS career_roadmaps_update_own ON public.career_roadmaps;
CREATE POLICY career_roadmaps_update_own ON public.career_roadmaps
    FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS career_roadmaps_delete_own ON public.career_roadmaps;
CREATE POLICY career_roadmaps_delete_own ON public.career_roadmaps
    FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 6.10. pdf_reports politikaları
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS pdf_reports_select_own ON public.pdf_reports;
CREATE POLICY pdf_reports_select_own ON public.pdf_reports
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS pdf_reports_select_admin ON public.pdf_reports;
CREATE POLICY pdf_reports_select_admin ON public.pdf_reports
    FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS pdf_reports_insert_own ON public.pdf_reports;
CREATE POLICY pdf_reports_insert_own ON public.pdf_reports
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS pdf_reports_update_own ON public.pdf_reports;
CREATE POLICY pdf_reports_update_own ON public.pdf_reports
    FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS pdf_reports_delete_own ON public.pdf_reports;
CREATE POLICY pdf_reports_delete_own ON public.pdf_reports
    FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 6.11. kvkk_consents politikaları
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS kvkk_consents_select_own ON public.kvkk_consents;
CREATE POLICY kvkk_consents_select_own ON public.kvkk_consents
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS kvkk_consents_select_admin ON public.kvkk_consents;
CREATE POLICY kvkk_consents_select_admin ON public.kvkk_consents
    FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS kvkk_consents_insert_own ON public.kvkk_consents;
CREATE POLICY kvkk_consents_insert_own ON public.kvkk_consents
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS kvkk_consents_update_own ON public.kvkk_consents;
CREATE POLICY kvkk_consents_update_own ON public.kvkk_consents
    FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS kvkk_consents_delete_own ON public.kvkk_consents;
CREATE POLICY kvkk_consents_delete_own ON public.kvkk_consents
    FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 6.12. audit_logs politikaları
-- Not: Denetim bütünlüğü için UPDATE yalnızca service_role'e bırakılmıştır;
--      normal kullanıcılar mevcut bir denetim kaydını değiştiremez.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS audit_logs_select_own ON public.audit_logs;
CREATE POLICY audit_logs_select_own ON public.audit_logs
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS audit_logs_select_admin ON public.audit_logs;
CREATE POLICY audit_logs_select_admin ON public.audit_logs
    FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS audit_logs_insert_own ON public.audit_logs;
CREATE POLICY audit_logs_insert_own ON public.audit_logs
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS audit_logs_update_deny ON public.audit_logs;
CREATE POLICY audit_logs_update_deny ON public.audit_logs
    FOR UPDATE
    USING (false)
    WITH CHECK (false);

DROP POLICY IF EXISTS audit_logs_delete_own ON public.audit_logs;
CREATE POLICY audit_logs_delete_own ON public.audit_logs
    FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 6.13. career_goals politikaları
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS career_goals_select_own ON public.career_goals;
CREATE POLICY career_goals_select_own ON public.career_goals
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS career_goals_select_admin ON public.career_goals;
CREATE POLICY career_goals_select_admin ON public.career_goals
    FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS career_goals_insert_own ON public.career_goals;
CREATE POLICY career_goals_insert_own ON public.career_goals
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS career_goals_update_own ON public.career_goals;
CREATE POLICY career_goals_update_own ON public.career_goals
    FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS career_goals_delete_own ON public.career_goals;
CREATE POLICY career_goals_delete_own ON public.career_goals
    FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 6.14. job_applications politikaları
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS job_applications_select_own ON public.job_applications;
CREATE POLICY job_applications_select_own ON public.job_applications
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS job_applications_select_admin ON public.job_applications;
CREATE POLICY job_applications_select_admin ON public.job_applications
    FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS job_applications_insert_own ON public.job_applications;
CREATE POLICY job_applications_insert_own ON public.job_applications
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS job_applications_update_own ON public.job_applications;
CREATE POLICY job_applications_update_own ON public.job_applications
    FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS job_applications_delete_own ON public.job_applications;
CREATE POLICY job_applications_delete_own ON public.job_applications
    FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 6.15. interview_prep_sessions politikaları
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS interview_prep_sessions_select_own ON public.interview_prep_sessions;
CREATE POLICY interview_prep_sessions_select_own ON public.interview_prep_sessions
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS interview_prep_sessions_select_admin ON public.interview_prep_sessions;
CREATE POLICY interview_prep_sessions_select_admin ON public.interview_prep_sessions
    FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS interview_prep_sessions_insert_own ON public.interview_prep_sessions;
CREATE POLICY interview_prep_sessions_insert_own ON public.interview_prep_sessions
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS interview_prep_sessions_update_own ON public.interview_prep_sessions;
CREATE POLICY interview_prep_sessions_update_own ON public.interview_prep_sessions
    FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS interview_prep_sessions_delete_own ON public.interview_prep_sessions;
CREATE POLICY interview_prep_sessions_delete_own ON public.interview_prep_sessions
    FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 6.16. linkedin_profiles politikaları
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS linkedin_profiles_select_own ON public.linkedin_profiles;
CREATE POLICY linkedin_profiles_select_own ON public.linkedin_profiles
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS linkedin_profiles_select_admin ON public.linkedin_profiles;
CREATE POLICY linkedin_profiles_select_admin ON public.linkedin_profiles
    FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS linkedin_profiles_insert_own ON public.linkedin_profiles;
CREATE POLICY linkedin_profiles_insert_own ON public.linkedin_profiles
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS linkedin_profiles_update_own ON public.linkedin_profiles;
CREATE POLICY linkedin_profiles_update_own ON public.linkedin_profiles
    FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS linkedin_profiles_delete_own ON public.linkedin_profiles;
CREATE POLICY linkedin_profiles_delete_own ON public.linkedin_profiles
    FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 6.17. job_match_analyses politikaları
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS job_match_analyses_select_own ON public.job_match_analyses;
CREATE POLICY job_match_analyses_select_own ON public.job_match_analyses
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS job_match_analyses_select_admin ON public.job_match_analyses;
CREATE POLICY job_match_analyses_select_admin ON public.job_match_analyses
    FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS job_match_analyses_insert_own ON public.job_match_analyses;
CREATE POLICY job_match_analyses_insert_own ON public.job_match_analyses
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS job_match_analyses_update_own ON public.job_match_analyses;
CREATE POLICY job_match_analyses_update_own ON public.job_match_analyses
    FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS job_match_analyses_delete_own ON public.job_match_analyses;
CREATE POLICY job_match_analyses_delete_own ON public.job_match_analyses
    FOR DELETE USING (auth.uid() = user_id);

-- =============================================================================
-- 7. ÖZEL (PRIVATE) SUPABASE STORAGE BUCKET'LARI VE RLS POLİTİKALARI
-- =============================================================================
-- Yol kuralı: {auth.uid()}/{dosya_yolu}
-- Her kullanıcı yalnızca kendi UUID öneki altındaki dosyalara erişebilir.
-- MAX_UPLOAD_SIZE_MB=10 -> 10485760 bayt

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'cv-uploads',
    'cv-uploads',
    false,
    10485760,
    ARRAY[
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'image/png',
        'image/jpeg',
        'image/webp',
        'text/plain'
    ]
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'generated-reports',
    'generated-reports',
    false,
    20971520,
    ARRAY['application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- cv-uploads politikaları
DROP POLICY IF EXISTS cv_uploads_select_own ON storage.objects;
CREATE POLICY cv_uploads_select_own ON storage.objects
    FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'cv-uploads'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS cv_uploads_insert_own ON storage.objects;
CREATE POLICY cv_uploads_insert_own ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'cv-uploads'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS cv_uploads_update_own ON storage.objects;
CREATE POLICY cv_uploads_update_own ON storage.objects
    FOR UPDATE
    TO authenticated
    USING (
        bucket_id = 'cv-uploads'
        AND (storage.foldername(name))[1] = auth.uid()::text
    )
    WITH CHECK (
        bucket_id = 'cv-uploads'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS cv_uploads_delete_own ON storage.objects;
CREATE POLICY cv_uploads_delete_own ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'cv-uploads'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- generated-reports politikaları
DROP POLICY IF EXISTS generated_reports_select_own ON storage.objects;
CREATE POLICY generated_reports_select_own ON storage.objects
    FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'generated-reports'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS generated_reports_insert_own ON storage.objects;
CREATE POLICY generated_reports_insert_own ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'generated-reports'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS generated_reports_update_own ON storage.objects;
CREATE POLICY generated_reports_update_own ON storage.objects
    FOR UPDATE
    TO authenticated
    USING (
        bucket_id = 'generated-reports'
        AND (storage.foldername(name))[1] = auth.uid()::text
    )
    WITH CHECK (
        bucket_id = 'generated-reports'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS generated_reports_delete_own ON storage.objects;
CREATE POLICY generated_reports_delete_own ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'generated-reports'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- =============================================================================
-- 8. KVKK HESAP SİLME VE VERİ SAKLAMA / İMHA YARDIMCI ÖRNEKLERİ
-- =============================================================================
-- DİKKAT: Aşağıdaki sorgular yalnızca referans amaçlıdır ve yorum satırı
--         olarak bırakılmıştır. Doğrudan şema kurulumunda ÇALIŞTIRILMAZ.
--
-- [A] Tam Hesap Silme Sırası (Next.js / Backend service_role üzerinden):
--   1. Önce Storage nesnelerini Supabase Storage API ile silin:
--      - cv-uploads/{user_id}/*
--      - generated-reports/{user_id}/*
--      (SQL üzerinden storage.objects silmek fiziksel dosyayı temizlemez;
--       mutlaka Storage API remove() kullanın.)
--   2. Ardından Auth Admin API ile kullanıcıyı silin:
--      supabase.auth.admin.deleteUser(userId)
--      ON DELETE CASCADE ilişkisi sayesinde profiles ve tüm public.* tabloları
--      otomatik olarak silinir.
--
-- [B] Süresi Dolan Eski Piyasa Araştırması Verilerini Temizleme (ör. 180 gün):
--   DELETE FROM public.market_research_runs
--   WHERE fetched_at < timezone('utc', now()) - interval '180 days';
--
-- [C] Süresi Dolan Denetim Kayıtlarını Temizleme (ör. 730 gün / 2 yıl):
--   DELETE FROM public.audit_logs
--   WHERE created_at < timezone('utc', now()) - interval '730 days';
--
-- [D] Kullanıcı Veri Dışa Aktarım (KVKK Md. 11) Örnek JSON Özeti:
--   SELECT jsonb_build_object(
--       'profile', (SELECT to_jsonb(p) FROM public.profiles p WHERE p.id = :target_uid),
--       'cv_documents', COALESCE((SELECT jsonb_agg(d) FROM public.cv_documents d WHERE d.user_id = :target_uid), '[]'::jsonb),
--       'cv_versions', COALESCE((SELECT jsonb_agg(v) FROM public.cv_versions v WHERE v.user_id = :target_uid), '[]'::jsonb),
--       'cv_parsed_profiles', COALESCE((SELECT jsonb_agg(pp) FROM public.cv_parsed_profiles pp WHERE pp.user_id = :target_uid), '[]'::jsonb),
--       'cv_analyses', COALESCE((SELECT jsonb_agg(a) FROM public.cv_analyses a WHERE a.user_id = :target_uid), '[]'::jsonb),
--       'kvkk_consents', COALESCE((SELECT jsonb_agg(c) FROM public.kvkk_consents c WHERE c.user_id = :target_uid), '[]'::jsonb)
--   );
--
-- [E] İlk Yönetici (Admin) Atama Örneği (yalnızca SQL Editor / service_role):
--   UPDATE public.profiles
--   SET role = 'admin'
--   WHERE id = '<ADMIN_AUTH_USER_UUID>';
-- =============================================================================
