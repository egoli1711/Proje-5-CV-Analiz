"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Legend,
} from "recharts";
import {
  Activity,
  Calendar,
  Target,
  FileCheck2,
  Cpu,
  TrendingUp,
  Rocket,
  SearchCheck,
  FileUp,
  Sparkles,
  ArrowRight,
  Clock,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { formatDateTR } from "@/lib/utils";
import type { DashboardPayload } from "@/lib/types";

const CHART_COLORS = ["#1E6FFF", "#0B1F3A", "#FFC93C", "#0EA5E9", "#10B981", "#6366F1"];

const ACTION_LABELS_TR: Record<string, string> = {
  REGISTER: "Hesap oluşturuldu",
  LOGIN: "Oturum açıldı",
  LOGOUT: "Oturum kapatıldı",
  CV_UPLOAD: "Yeni CV sürümü yüklendi",
  CV_PROFILE_UPDATE: "CV bilgileri onaylandı",
  CV_DELETE: "CV sürümü silindi",
  CV_ANALYSIS_RUN: "CV analizi tamamlandı",
  MARKET_RESEARCH_RUN: "Piyasa araştırması yapıldı",
  SKILL_COMPARISON_RUN: "Beceri karşılaştırması yapıldı",
  ROADMAP_GENERATE: "Kariyer yol haritası oluşturuldu",
  PDF_REPORT_GENERATE: "PDF raporu oluşturuldu",
  PDF_REPORT_DOWNLOAD: "PDF raporu indirildi",
  PROFILE_UPDATE: "Profil güncellendi",
  CONSENT_GRANTED: "KVKK rızası verildi",
  CONSENT_REVOKED: "KVKK rızası geri çekildi",
  KVKK_DATA_EXPORT: "Veri dışa aktarımı yapıldı",
};

function EmptyChartState({
  text,
  href,
  cta,
}: {
  text: string;
  href: string;
  cta: string;
}) {
  return (
    <div className="flex h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
      <p className="text-xs sm:text-sm text-slate-500 max-w-xs mb-3">{text}</p>
      <Link href={href}>
        <Button size="sm" variant="outline">
          {cta}
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </Link>
    </div>
  );
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/dashboard", { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) return null;
        if (!res.ok) throw new Error("Panel verileri alınamadı.");
        return (await res.json()) as DashboardPayload;
      })
      .then((payload) => {
        if (payload) setData(payload);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Bir hata oluştu."))
      .finally(() => setLoading(false));
  }, []);

  const kpis = data?.kpis;
  const kpiCards = [
    {
      label: "Toplam CV Analizi",
      value: kpis ? String(kpis.total_analyses) : "—",
      icon: Activity,
      accent: "bg-brand-light text-brand",
      sub: data?.has_cv ? "Kayıtlı analiz sayısı" : "Henüz CV yüklenmedi",
    },
    {
      label: "Son Analiz Tarihi",
      value: kpis?.last_analysis_date ? formatDateTR(kpis.last_analysis_date) : "—",
      icon: Calendar,
      accent: "bg-navy-50 text-navy",
      sub: data?.latest_analysis_mode
        ? data.latest_analysis_mode === "llm"
          ? "Motor: LLM"
          : "Motor: Yerel NLP"
        : "Analiz bekleniyor",
    },
    {
      label: "Kariyer Uyum Puanı",
      value: kpis?.career_fit_score != null ? `${Math.round(kpis.career_fit_score)}` : "—",
      icon: Target,
      accent: "bg-accent-light text-accent-text",
      sub: data?.latest_experience_level
        ? `Seviye: ${data.latest_experience_level}`
        : "/ 100 puan",
    },
    {
      label: "CV Kalite Puanı",
      value: kpis?.cv_quality_score != null ? `${Math.round(kpis.cv_quality_score)}` : "—",
      icon: FileCheck2,
      accent: "bg-emerald-50 text-emerald-700",
      sub:
        data?.latest_ats_score != null
          ? `ATS Uyumu: ${Math.round(data.latest_ats_score)}`
          : "/ 100 puan",
    },
    {
      label: "Teknik Yetkinlik Puanı",
      value:
        kpis?.technical_competency_score != null
          ? `${Math.round(kpis.technical_competency_score)}`
          : "—",
      icon: Cpu,
      accent: "bg-sky-50 text-sky-700",
      sub: "/ 100 puan",
    },
    {
      label: "Piyasa Rekabet Puanı",
      value:
        kpis?.market_competitiveness_score != null
          ? `${Math.round(kpis.market_competitiveness_score)}`
          : "—",
      icon: TrendingUp,
      accent: "bg-indigo-50 text-indigo-700",
      sub: "/ 100 puan",
    },
    {
      label: "Gelişim Potansiyeli",
      value:
        kpis?.growth_potential_score != null ? `${Math.round(kpis.growth_potential_score)}` : "—",
      icon: Rocket,
      accent: "bg-brand-light text-brand",
      sub: "/ 100 puan",
    },
    {
      label: "Son Araştırma Tarihi",
      value: kpis?.last_research_date ? formatDateTR(kpis.last_research_date) : "—",
      icon: SearchCheck,
      accent: "bg-amber-50 text-amber-700",
      sub: data?.has_market_research ? "Canlı piyasa kaydı" : "Araştırma yapılmadı",
    },
  ];

  return (
    <AppShell
      title="Kariyer Kontrol Paneli"
      subtitle="Gerçek CV analizleriniz ve piyasa araştırmalarınızdan üretilen canlı metrikler."
      activeCv={data?.active_cv}
      actions={
        <Link href="/cv-upload">
          <Button size="sm">
            <FileUp className="h-4 w-4" />
            <span className="hidden sm:inline">CV Yükle</span>
          </Button>
        </Link>
      }
    >
      {error && (
        <Alert variant="danger" className="mb-6">
          <AlertTitle>Hata</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Onboarding CTA banner when user has no CV or analysis yet */}
      {!loading && data && !data.has_analysis && (
        <div className="mb-6 rounded-2xl bg-navy text-white p-6 sm:p-8 shadow-navy relative overflow-hidden">
          <div className="absolute right-0 top-0 h-full w-1/3 bg-[radial-gradient(circle_at_right,_rgba(255,201,60,0.25),_transparent_70%)]" />
          <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <Badge className="bg-accent text-navy border-accent">Başlangıç Rehberi</Badge>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold">
                {data.has_cv
                  ? "CV'niz hazır! İlk yapay zekâ analizini başlatın."
                  : "Gerçek kariyer verilerinizi görmek için PDF CV'nizi yükleyin."}
              </h2>
              <p className="text-sm text-navy-100 leading-relaxed">
                Bu panel yalnızca sizin yüklediğiniz gerçek özgeçmiş ve çalıştırdığınız
                analizlerden hesaplanır. Sahte veya rastgele veri gösterilmez.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              {!data.has_cv ? (
                <Link href="/cv-upload">
                  <Button variant="accent" size="lg">
                    <FileUp className="h-4 w-4" />
                    PDF CV Yükle
                  </Button>
                </Link>
              ) : (
                <Link href="/analysis">
                  <Button variant="accent" size="lg">
                    <Sparkles className="h-4 w-4" />
                    Analizi Başlat
                  </Button>
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 8 KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {loading
          ? Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-[112px]" />)
          : kpiCards.map((kpi) => {
              const Icon = kpi.icon;
              return (
                <Card key={kpi.label} className="hover:shadow-card-hover transition-shadow">
                  <CardContent className="p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-500 truncate">{kpi.label}</p>
                        <p className="font-display text-2xl sm:text-[26px] font-extrabold text-navy mt-1.5 tracking-tight">
                          {kpi.value}
                        </p>
                      </div>
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${kpi.accent}`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                    </div>
                    <p className="text-[11px] font-medium text-slate-400 mt-2 truncate">
                      {kpi.sub}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
      </section>

      {/* 6 Required Recharts Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* 1. Genel Kariyer Performans Grafiği */}
        <Card>
          <CardHeader>
            <CardTitle>1. Genel Kariyer Performans Grafiği</CardTitle>
            <CardDescription>Son analiz skorlarınız ve ideal hedef kıyaslaması</CardDescription>
          </CardHeader>
          <CardContent>
            {data?.charts.career_performance.length ? (
              <div className="h-[270px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.charts.career_performance}
                    margin={{ top: 8, right: 12, left: -16, bottom: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis
                      dataKey="metric"
                      tick={{ fontSize: 11, fill: "#475569" }}
                      interval={0}
                      angle={-15}
                      textAnchor="end"
                    />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#475569" }} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "12px",
                        border: "1px solid #E2E8F0",
                        fontSize: "12px",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Bar dataKey="skor" name="Skorunuz" fill="#1E6FFF" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="hedef" name="Hedef" fill="#FFC93C" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyChartState
                text="Genel performans grafiği için ilk CV analizinizi çalıştırın."
                href="/analysis"
                cta="CV Analizine Git"
              />
            )}
          </CardContent>
        </Card>

        {/* 2. Yetkinlik Radar Grafiği */}
        <Card>
          <CardHeader>
            <CardTitle>2. Yetkinlik Radar Grafiği</CardTitle>
            <CardDescription>
              Mesleki, teknik, deneyim, uzmanlık, sektör ve proje dengesi
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data?.charts.competency_radar.length ? (
              <div className="h-[270px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={data.charts.competency_radar} outerRadius="72%">
                    <PolarGrid stroke="#CBD5E1" />
                    <PolarAngleAxis dataKey="subject" tick={{ fontSize: 12, fill: "#0B1F3A" }} />
                    <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "#64748B" }} />
                    <Radar
                      name="Yetkinlik Skoru"
                      dataKey="skor"
                      stroke="#1E6FFF"
                      fill="#1E6FFF"
                      fillOpacity={0.3}
                      strokeWidth={2}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "12px",
                        border: "1px solid #E2E8F0",
                        fontSize: "12px",
                      }}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyChartState
                text="Yetkinlik radarını görüntülemek için bir CV analizi tamamlayın."
                href="/analysis"
                cta="Analiz Başlat"
              />
            )}
          </CardContent>
        </Card>

        {/* 3. CV ve Piyasa Becerileri Karşılaştırması */}
        <Card>
          <CardHeader>
            <CardTitle>3. CV ve Piyasa Becerileri Karşılaştırması</CardTitle>
            <CardDescription>
              En çok talep edilen becerilerde CV karşılık oranı (%)
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data?.charts.cv_vs_market.length ? (
              <div className="h-[270px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.charts.cv_vs_market}
                    margin={{ top: 8, right: 12, left: -16, bottom: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis
                      dataKey="skill"
                      tick={{ fontSize: 11, fill: "#475569" }}
                      interval={0}
                      angle={-18}
                      textAnchor="end"
                    />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#475569" }} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "12px",
                        border: "1px solid #E2E8F0",
                        fontSize: "12px",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Bar dataKey="cv" name="CV'nizde Mevcut" fill="#0B1F3A" radius={[6, 6, 0, 0]} />
                    <Bar
                      dataKey="piyasa"
                      name="Piyasa Talebi (%)"
                      fill="#1E6FFF"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyChartState
                text="Bu grafik için canlı piyasa araştırması ve beceri karşılaştırması çalıştırın."
                href="/market-research"
                cta="Piyasa Araştırmasına Git"
              />
            )}
          </CardContent>
        </Card>

        {/* 4. Güçlü ve Zayıf Yönler Grafiği */}
        <Card>
          <CardHeader>
            <CardTitle>4. Güçlü ve Zayıf Yönler Grafiği</CardTitle>
            <CardDescription>CV kalite boyutlarının yüksekten düşüğe sıralaması</CardDescription>
          </CardHeader>
          <CardContent>
            {data?.charts.strengths_weaknesses.length ? (
              <div className="h-[270px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.charts.strengths_weaknesses}
                    layout="vertical"
                    margin={{ top: 4, right: 18, left: 20, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: "#475569" }} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={118}
                      tick={{ fontSize: 11, fill: "#0B1F3A" }}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "12px",
                        border: "1px solid #E2E8F0",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="skor" name="Skor" radius={[0, 6, 6, 0]}>
                      {data.charts.strengths_weaknesses.map((entry, idx) => (
                        <Cell
                          key={entry.name + idx}
                          fill={entry.tip === "Güçlü" ? "#1E6FFF" : "#FFC93C"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyChartState
                text="Güçlü ve geliştirilmesi gereken alanlar analiz sonrası listelenir."
                href="/analysis"
                cta="Analiz Sayfası"
              />
            )}
          </CardContent>
        </Card>

        {/* 5. Mesleki Talep Dağılımı */}
        <Card>
          <CardHeader>
            <CardTitle>5. Mesleki Talep Dağılımı</CardTitle>
            <CardDescription>Piyasa ilanlarında en sık geçen yetkinlik ve alan yoğunluğu</CardDescription>
          </CardHeader>
          <CardContent>
            {data?.charts.market_demand_distribution.length ? (
              <div className="h-[270px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.charts.market_demand_distribution}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={58}
                      outerRadius={96}
                      paddingAngle={3}
                      label={({ name, percent }) => `${name} (${Math.round((percent || 0) * 100)}%)`}
                    >
                      {data.charts.market_demand_distribution.map((entry, index) => (
                        <Cell
                          key={entry.name + index}
                          fill={CHART_COLORS[index % CHART_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: "12px",
                        border: "1px solid #E2E8F0",
                        fontSize: "12px",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyChartState
                text="Henüz canlı ilan verisi toplanmadı. Piyasa araştırması başlatarak talep dağılımını görün."
                href="/market-research"
                cta="Piyasa Araştır"
              />
            )}
          </CardContent>
        </Card>

        {/* 6. Kariyer Gelişim Grafiği */}
        <Card>
          <CardHeader>
            <CardTitle>6. Kariyer Gelişim Grafiği</CardTitle>
            <CardDescription>Zaman içindeki CV analiz skorlarınızın gelişim eğrisi</CardDescription>
          </CardHeader>
          <CardContent>
            {data?.charts.career_progression.length ? (
              <div className="h-[270px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={data.charts.career_progression}
                    margin={{ top: 8, right: 16, left: -16, bottom: 16 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#475569" }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#475569" }} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "12px",
                        border: "1px solid #E2E8F0",
                        fontSize: "12px",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Line
                      type="monotone"
                      dataKey="uyum"
                      name="Kariyer Uyumu"
                      stroke="#1E6FFF"
                      strokeWidth={2.5}
                      dot={{ r: 4 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="kalite"
                      name="CV Kalitesi"
                      stroke="#0B1F3A"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="ats"
                      name="ATS Uyumu"
                      stroke="#FFC93C"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyChartState
                text="Analiz geçmişiniz oluştukça gelişim eğrisi burada görüntülenecektir."
                href="/history"
                cta="Analiz Geçmişi"
              />
            )}
          </CardContent>
        </Card>
      </section>

      {/* Recent Activity */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="h-4 w-4 text-brand" />
            Son İşlemler ve Denetim Özeti
          </CardTitle>
        </CardHeader>
        <CardContent>
          {data?.recent_activities?.length ? (
            <div className="divide-y divide-slate-100">
              {data.recent_activities.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 py-2.5 text-sm"
                >
                  <span className="font-medium text-navy">
                    {ACTION_LABELS_TR[log.action] || log.action}
                  </span>
                  <span className="text-xs text-slate-400">
                    {formatDateTR(log.created_at, true)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">Henüz kayıtlı bir işlem bulunmuyor.</p>
          )}
        </CardContent>
      </Card>
    </AppShell>
  );
}
