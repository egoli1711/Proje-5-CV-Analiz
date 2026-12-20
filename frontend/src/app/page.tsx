import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  FileSearch,
  Sparkles,
  TrendingUp,
  GitCompareArrows,
  Route,
  FileText,
  ShieldCheck,
  Lock,
  CheckCircle2,
  BarChart3,
  Award,
} from "lucide-react";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Badge } from "@/components/ui/badge";

const MODULES = [
  {
    icon: FileSearch,
    title: "13 Alanlı CV Ayrıştırma & OCR",
    desc: "PDF özgeçmişinizi anında tarar; deneyim, beceri, eğitim, dil, sertifika ve proje bilgilerini güven skoruyla çıkarır ve düzenlemenizi sağlar.",
  },
  {
    icon: Sparkles,
    title: "Kanıta Dayalı AI Analizi (A–F)",
    desc: "Mesleki yetkinlik, CV kalitesi, ATS uyumu, kariyer potansiyeli, güçlü/zayıf yönler ve risk analizini CV'nizdeki gerçek alıntılarla sunar.",
  },
  {
    icon: TrendingUp,
    title: "Canlı Piyasa Araştırması",
    desc: "İzinli iş ilanı kaynaklarını sorgular, veri yeterlilik durumunu şeffaf biçimde bildirir ve Türkiye & global ilan portallarına doğrudan yönlendirir.",
  },
  {
    icon: GitCompareArrows,
    title: "Beceri Boşluğu Eşleştirme",
    desc: "Mevcut becerileriniz ile piyasa taleplerini karşılaştırır; eksik, avantaj sağlayan ve öncelikli öğrenilmesi gereken becerileri sıralar.",
  },
  {
    icon: Route,
    title: "0–12 Aylık Kariyer Yol Haritası",
    desc: "Kısa, orta ve uzun vadede neden gerekli olduğunu, beklenen faydasını ve öğrenme kaynaklarını içeren takip edilebilir aksiyon planı üretir.",
  },
  {
    icon: FileText,
    title: "Kurumsal A4 PDF Rapor Merkezi",
    desc: "16 bölümlük, lacivert-mavi kurumsal tasarıma sahip, yazdırılabilir ve indirilebilir profesyonel Türkçe analiz raporları oluşturur.",
  },
];

const STEPS = [
  {
    num: "01",
    title: "PDF CV'nizi Yükleyin",
    desc: "Özgeçmişiniz güvenli özel depolamaya alınır, 13 standart alan çıkarılır ve onayınıza sunulur.",
  },
  {
    num: "02",
    title: "KVKK Kontrollü Analiz",
    desc: "Açık rızanızla LLM veya şeffaf yerel NLP rubrik motoru üzerinden A–F kategorilerinde puanlama yapılır.",
  },
  {
    num: "03",
    title: "Piyasa ve Beceri Eşleştirme",
    desc: "Hedef rolünüze ait gerçek talep verileriyle güçlü yönleriniz ve eksik yetkinlikleriniz ölçülür.",
  },
  {
    num: "04",
    title: "Yol Haritası ve PDF Rapor",
    desc: "Kişiselleştirilmiş gelişim planınızı takip edin ve kurumsal A4 PDF raporunuzu tek tıkla indirin.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-surface-canvas text-navy">
      {/* Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/">
            <BrandLogo />
          </Link>
          <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-slate-600">
            <a href="#moduller" className="hover:text-navy transition-colors">
              Modüller
            </a>
            <a href="#nasil-calisir" className="hover:text-navy transition-colors">
              Nasıl Çalışır?
            </a>
            <a href="#guvenlik" className="hover:text-navy transition-colors">
              KVKK & Güvenlik
            </a>
          </nav>
          <div className="flex items-center gap-2.5">
            <Link
              href="/auth"
              className="rounded-xl px-4 py-2 text-sm font-semibold text-navy hover:bg-slate-100 transition-colors"
            >
              Giriş Yap
            </Link>
            <Link
              href="/auth?tab=register"
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-hover transition-colors"
            >
              Ücretsiz Başla
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-navy text-white">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(30,111,255,0.35),_transparent_55%)]" />
        <div className="absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-accent/15 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="grid lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-accent/40 bg-accent/15 px-3.5 py-1.5 text-xs font-bold text-accent">
                <Award className="h-3.5 w-3.5" />
                Türkiye Odaklı • Kanıta Dayalı Kariyer Zekâsı SaaS Platformu
              </div>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight leading-[1.1]">
                Özgeçmişinizi{" "}
                <span className="text-accent">ölçülebilir kariyer stratejisine</span>{" "}
                dönüştürün.
              </h1>

              <p className="max-w-2xl text-base sm:text-lg text-navy-100 leading-relaxed">
                CV INTELLIGENCE; PDF özgeçmişinizi 13 alanda ayrıştırır, ATS ve mesleki
                yeterliliğinizi kanıta dayalı analiz eder, gerçek iş piyasası talepleriyle
                karşılaştırır ve 16 bölümlük kurumsal A4 PDF rapor üretir.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <Link
                  href="/auth"
                  className="inline-flex items-center gap-2 rounded-xl bg-accent px-6 py-3.5 text-sm sm:text-base font-extrabold text-navy shadow-lg hover:bg-accent-hover transition-all"
                >
                  Hemen Analiz Başlat
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-6 py-3.5 text-sm sm:text-base font-semibold text-white hover:bg-white/20 transition-all"
                >
                  Kontrol Paneline Git
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 text-xs sm:text-sm text-navy-200">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-accent" />
                  6698 Sayılı KVKK Uyumlu
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-accent" />
                  İzinsiz Scraping Yok
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-accent" />
                  Şeffaf Analiz Motoru
                </span>
              </div>
            </div>

            {/* Preview Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-md shadow-navy">
                <div className="rounded-xl bg-white p-5 text-navy shadow-lg space-y-5">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Örnek Analiz Mimarisi
                      </p>
                      <h3 className="font-display text-base font-extrabold text-navy">
                        A–F Çok Boyutlu Raporlama
                      </h3>
                    </div>
                    <Badge variant="accent">16 Bölüm PDF</Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-surface-canvas p-3 border border-slate-100">
                      <p className="text-[11px] font-semibold text-slate-500">Analiz Kategorisi</p>
                      <p className="font-display text-xl font-extrabold text-navy mt-0.5">6 Modül</p>
                      <p className="text-[11px] text-brand font-semibold">Yetkinlik → Risk</p>
                    </div>
                    <div className="rounded-xl bg-surface-canvas p-3 border border-slate-100">
                      <p className="text-[11px] font-semibold text-slate-500">Etkileşimli Grafik</p>
                      <p className="font-display text-xl font-extrabold text-navy mt-0.5">6 Grafik</p>
                      <p className="text-[11px] text-emerald-600 font-semibold">Gerçek Veri Akışı</p>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {[
                      { label: "13 Standart CV Alanı Doğrulama", pct: 100, color: "bg-brand" },
                      { label: "Kanıt Alıntılı ATS & Kalite Skoru", pct: 85, color: "bg-navy" },
                      { label: "Kısa / Orta / Uzun Vade Yol Haritası", pct: 90, color: "bg-accent" },
                    ].map((row) => (
                      <div key={row.label}>
                        <div className="flex justify-between text-xs font-semibold mb-1">
                          <span className="text-slate-600">{row.label}</span>
                          <span className="text-navy">%{row.pct}</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${row.color}`}
                            style={{ width: `${row.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between rounded-xl bg-brand-light px-3.5 py-2.5 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-navy">
                      <BarChart3 className="h-4 w-4 text-brand" />
                      Tüm veriler kullanıcının gerçek CV&apos;sinden üretilir
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Trust / KVKK Strip */}
      <section id="guvenlik" className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                icon: ShieldCheck,
                title: "Açık Rıza Yönetimi",
                desc: "KVKK Madde 11 kapsamında dilediğiniz an rızanızı açıp kapatın.",
              },
              {
                icon: Lock,
                title: "Gizli Dosya Depolama",
                desc: "PDF CV ve raporlarınız yalnızca sizin oturumunuzla indirilebilir.",
              },
              {
                icon: CheckCircle2,
                title: "Sahte İlan Yok",
                desc: "Canlı veri yoksa sistem açıkça bildirir; resmi portallara yönlendirir.",
              },
              {
                icon: FileText,
                title: "Veri Taşınabilirliği",
                desc: "Tüm verilerinizi JSON olarak indirin veya hesabınızı kalıcı silin.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-light text-brand">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-navy">{item.title}</h4>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{item.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6 Modules Grid */}
      <section id="moduller" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <Badge variant="default" className="mb-3">
            Uçtan Uca Kariyer Analiz Mimarisi
          </Badge>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-navy tracking-tight">
            Tek Platformda 6 Güçlü Modül
          </h2>
          <p className="text-slate-500 mt-3 text-sm sm:text-base">
            PDF ayrıştırmadan kurumsal A4 raporlamaya kadar her adım şeffaf, denetlenebilir ve
            Türkçe iş piyasasına uygun tasarlandı.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {MODULES.map((m) => {
            const Icon = m.icon;
            return (
              <div
                key={m.title}
                className="group rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card hover:shadow-card-hover hover:border-brand/40 transition-all"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-navy text-accent mb-4 group-hover:bg-brand group-hover:text-white transition-colors">
                  <Icon className="h-6 w-6" />
                </div>
                <h3 className="font-display text-lg font-bold text-navy">{m.title}</h3>
                <p className="text-sm text-slate-500 mt-2 leading-relaxed">{m.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4-Step Workflow */}
      <section id="nasil-calisir" className="bg-white border-y border-slate-200 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <Badge variant="accent" className="mb-3">
              4 Adımda Profesyonel Değerlendirme
            </Badge>
            <h2 className="font-display text-3xl font-extrabold text-navy tracking-tight">
              Nasıl Çalışır?
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {STEPS.map((s) => (
              <div
                key={s.num}
                className="relative rounded-2xl bg-surface-canvas p-6 border border-slate-200/70"
              >
                <span className="font-display text-3xl font-extrabold text-brand/25">
                  {s.num}
                </span>
                <h3 className="font-display text-base font-bold text-navy mt-2">{s.title}</h3>
                <p className="text-sm text-slate-500 mt-2 leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Banner */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-navy p-8 sm:p-12 text-center text-white relative overflow-hidden shadow-navy">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_left,_rgba(255,201,60,0.16),_transparent_45%)]" />
          <div className="relative max-w-2xl mx-auto space-y-5">
            <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight">
              Kariyerinizde Bir Sonraki Adımı Verilerle Planlayın
            </h2>
            <p className="text-sm sm:text-base text-navy-100">
              Ücretsiz hesabınızı oluşturun, gerçek PDF CV&apos;nizi yükleyin ve dakikalar içinde
              kapsamlı kariyer analiz raporunuzu alın.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                href="/auth?tab=register"
                className="inline-flex items-center gap-2 rounded-xl bg-accent px-6 py-3.5 text-sm font-extrabold text-navy hover:bg-accent-hover transition-colors"
              >
                Hesap Oluştur
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/auth"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-6 py-3.5 text-sm font-semibold text-white hover:bg-white/20 transition-colors"
              >
                Giriş Yap
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <BrandLogo />
          <p>© {new Date().getFullYear()} CV INTELLIGENCE. Tüm hakları saklıdır. • KVKK 6698 Uyumlu</p>
        </div>
      </footer>
    </div>
  );
}
