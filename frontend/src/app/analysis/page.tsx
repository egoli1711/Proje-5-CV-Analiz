"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Quote,
  Cpu,
  FileWarning,
  ArrowRight,
  Target,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTR, priorityBadgeVariant } from "@/lib/utils";
import type {
  CVVersionSummary,
  CompetencyDimension,
  QualityDimension,
  StoredAnalysis,
} from "@/lib/types";

const COMP_LABELS: Record<string, string> = {
  mesleki_yeterlilik: "Mesleki Yeterlilik",
  teknik_bilgi: "Teknik Bilgi",
  deneyim_seviyesi: "Deneyim Seviyesi",
  uzmanlik_derinligi: "Uzmanlık Derinliği",
  sektorel_bilgi: "Sektörel Bilgi",
  proje_deneyimi: "Proje Deneyimi",
};

const QUALITY_LABELS: Record<string, string> = {
  duzen: "Düzen ve Okunabilirlik",
  icerik_butunlugu: "İçerik Bütünlüğü",
  dil_ve_anlatim: "Dil ve Anlatım",
  ats_uyumlulugu: "ATS Uyumluluğu",
  anahtar_kelime_kullanimi: "Anahtar Kelime Kullanımı",
  olculebilir_basari_ifadeleri: "Ölçülebilir Başarı İfadeleri",
  eksik_bolumler: "Bölüm Tamamlığı",
};

export default function AnalysisPage() {
  const [versions, setVersions] = useState<CVVersionSummary[]>([]);
  const [selectedVersionId, setSelectedVersionId] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [analyses, setAnalyses] = useState<StoredAnalysis[]>([]);
  const [active, setActive] = useState<StoredAnalysis | null>(null);
  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [consentNeeded, setConsentNeeded] = useState(false);
  const [grantingConsent, setGrantingConsent] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [cvRes, anRes] = await Promise.all([
        fetch("/api/cvs", { cache: "no-store" }),
        fetch("/api/analysis", { cache: "no-store" }),
      ]);
      if (cvRes.ok) {
        const cvData = (await cvRes.json()) as { versions: CVVersionSummary[] };
        setVersions(cvData.versions || []);
        if (cvData.versions?.length && !selectedVersionId) {
          setSelectedVersionId(cvData.versions[0].id);
          if (cvData.versions[0].profile_summary?.profession && !targetRole) {
            setTargetRole(cvData.versions[0].profile_summary.profession);
          }
        }
      }
      if (anRes.ok) {
        const anData = (await anRes.json()) as { analyses: StoredAnalysis[] };
        setAnalyses(anData.analyses || []);
        if (anData.analyses?.length) {
          setActive(anData.analyses[0]);
        }
      }
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function runAnalysis() {
    if (!selectedVersionId) {
      setError("Önce bir CV yüklemeniz veya seçmeniz gerekiyor.");
      return;
    }
    setError(null);
    setConsentNeeded(false);
    setRunning(true);
    try {
      const res = await fetch("/api/analysis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version_id: selectedVersionId,
          target_role: targetRole.trim() || null,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        code?: string;
        analysis?: StoredAnalysis;
      };
      if (res.status === 403 && data.code === "KVKK_AI_CONSENT_REQUIRED") {
        setConsentNeeded(true);
        setError(data.error || "KVKK AI açık rızası gerekiyor.");
        return;
      }
      if (!res.ok || !data.analysis) {
        setError(data.error || "Analiz çalıştırılamadı.");
        return;
      }
      setActive(data.analysis);
      setAnalyses((prev) => [data.analysis!, ...prev]);
    } catch {
      setError("Analiz servisi ile bağlantı kurulamadı.");
    } finally {
      setRunning(false);
    }
  }

  async function grantAiConsentAndRun() {
    setGrantingConsent(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consents: { ai_transfer: true } }),
      });
      if (!res.ok) {
        setError("KVKK rızası kaydedilemedi.");
        return;
      }
      setConsentNeeded(false);
      setError(null);
      await runAnalysis();
    } finally {
      setGrantingConsent(false);
    }
  }

  const r = active?.result;

  return (
    <AppShell
      title="CV Analiz Sonuçları (A–F)"
      subtitle="Kanıt alıntılı mesleki yetkinlik, ATS uyumu, kariyer potansiyeli ve risk değerlendirmesi."
      actions={
        active ? (
          <Link href="/reports">
            <Button size="sm" variant="navy">
              PDF Rapor Oluştur
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        ) : null
      }
    >
      {/* Trigger panel */}
      <Card className="mb-6 border-brand/20 bg-white">
        <CardContent className="p-5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-5 space-y-1.5">
              <Label htmlFor="an-cv">Analiz Edilecek CV Sürümü</Label>
              <Select
                id="an-cv"
                value={selectedVersionId}
                onChange={(e) => setSelectedVersionId(e.target.value)}
              >
                {versions.length === 0 ? (
                  <option value="">Henüz CV yüklenmedi</option>
                ) : (
                  versions.map((v) => (
                    <option key={v.id} value={v.id}>
                      v{v.version_number} — {v.file_name}
                    </option>
                  ))
                )}
              </Select>
            </div>
            <div className="md:col-span-4 space-y-1.5">
              <Label htmlFor="an-role">Hedef Pozisyon (Opsiyonel)</Label>
              <Input
                id="an-role"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="Örn: Kıdemli Backend Geliştirici"
              />
            </div>
            <div className="md:col-span-3">
              <Button
                className="w-full"
                onClick={runAnalysis}
                disabled={running || !selectedVersionId}
              >
                <Sparkles className="h-4 w-4" />
                {running ? "Analiz Ediliyor..." : "AI Analizi Başlat"}
              </Button>
            </div>
          </div>
          {!loading && versions.length === 0 && (
            <div className="mt-4 flex items-center justify-between rounded-xl bg-accent-light px-4 py-3 text-xs text-accent-text">
              <span>Analiz başlatabilmek için önce PDF CV&apos;nizi yükleyin.</span>
              <Link href="/cv-upload" className="font-bold underline">
                CV Yükle →
              </Link>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Inline KVKK AI Consent prompt */}
      {consentNeeded && (
        <Alert variant="warning" className="mb-6">
          <ShieldCheck className="h-5 w-5 shrink-0 mt-0.5 text-accent-text" />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 w-full">
            <div>
              <AlertTitle>KVKK Yapay Zekâ Açık Rızası Gerekli</AlertTitle>
              <AlertDescription>
                CV metninizin analiz edilebilmesi için açık rızanız gerekmektedir. Harici LLM
                anahtarı tanımlı değilse verileriniz sunucudan dışarı çıkmaz; yerel NLP rubrik
                motoru kullanılır.
              </AlertDescription>
            </div>
            <Button
              variant="navy"
              size="sm"
              disabled={grantingConsent}
              onClick={grantAiConsentAndRun}
              className="shrink-0"
            >
              {grantingConsent ? "Onaylanıyor..." : "Onayla ve Analizi Başlat"}
            </Button>
          </div>
        </Alert>
      )}

      {error && !consentNeeded && (
        <Alert variant="danger" className="mb-6">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Results */}
      {!active || !r ? (
        <Card className="p-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-light text-brand mb-3">
            <Target className="h-7 w-7" />
          </div>
          <h3 className="font-display text-lg font-bold text-navy">Henüz analiz sonucu yok</h3>
          <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
            Yukarıdan CV sürümünüzü seçip &ldquo;AI Analizi Başlat&rdquo; butonuna tıklayarak A–F
            kategorilerindeki detaylı raporu oluşturabilirsiniz.
          </p>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Executive Summary Banner */}
          <Card className="bg-navy text-white border-navy-700">
            <CardContent className="p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="bg-accent text-navy border-accent">
                    <Cpu className="h-3.5 w-3.5" />
                    {active.analysis_mode === "llm"
                      ? `LLM (${active.model_used})`
                      : "Yerel NLP Rubrik Analizi"}
                  </Badge>
                  <Badge className="bg-white/15 text-white border-white/20">
                    Seviye: {active.experience_level}
                  </Badge>
                  <Badge className="bg-white/15 text-white border-white/20">
                    ATS Skoru: {Math.round(active.ats_score)} / 100
                  </Badge>
                </div>
                <span className="text-xs text-navy-200">
                  {formatDateTR(active.created_at, true)}
                </span>
              </div>

              <div>
                <h2 className="font-display text-lg font-bold text-accent mb-1">Yönetici Özeti</h2>
                <p className="text-sm text-navy-100 leading-relaxed">{r.executive_summary}</p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2">
                {[
                  { label: "Kariyer Uyumu", val: active.career_fit_score },
                  { label: "CV Kalitesi", val: active.cv_quality_score },
                  { label: "Teknik Yetkinlik", val: active.technical_score },
                  { label: "Piyasa Rekabeti", val: active.market_competitiveness_score },
                  { label: "Gelişim Potansiyeli", val: active.growth_potential_score },
                ].map((s) => (
                  <div
                    key={s.label}
                    className="rounded-xl bg-white/10 border border-white/10 p-3 text-center"
                  >
                    <p className="text-[11px] text-navy-200 font-medium">{s.label}</p>
                    <p className="font-display text-2xl font-extrabold text-white mt-0.5">
                      {Math.round(s.val)}
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {r.evidence_warnings?.length > 0 && (
            <Alert variant="warning">
              <FileWarning className="h-4 w-4 shrink-0 mt-0.5 text-accent-text" />
              <div>
                <AlertTitle className="text-xs font-bold uppercase">Kanıt Uyarıları</AlertTitle>
                <ul className="list-disc pl-4 text-xs mt-1 space-y-0.5">
                  {r.evidence_warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            </Alert>
          )}

          {/* A–F Structured Tabs */}
          <Tabs defaultValue="A">
            <TabsList className="w-full justify-start">
              <TabsTrigger value="A">A. Mesleki Yetkinlik</TabsTrigger>
              <TabsTrigger value="B">B. CV Kalitesi & ATS</TabsTrigger>
              <TabsTrigger value="C">C. Kariyer Potansiyeli</TabsTrigger>
              <TabsTrigger value="D">D. Güçlü Yönler</TabsTrigger>
              <TabsTrigger value="E">E. Gelişim Alanları</TabsTrigger>
              <TabsTrigger value="F">F. Risk Analizi</TabsTrigger>
            </TabsList>

            {/* A */}
            <TabsContent value="A">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(Object.entries(r.professional_competency || {}) as Array<[string, CompetencyDimension]>).map(([key, dim]) => (
                  <Card key={key}>
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between gap-2">
                        <CardTitle className="text-base">{COMP_LABELS[key] || key}</CardTitle>
                        <Badge variant={dim.score >= 75 ? "success" : dim.score >= 55 ? "default" : "warning"}>
                          {dim.score} / 100
                        </Badge>
                      </div>
                      <Progress value={dim.score} className="mt-2" />
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <p className="text-sm text-slate-600 leading-relaxed">{dim.assessment}</p>
                      {dim.evidence?.length > 0 && (
                        <div className="space-y-1.5 rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1">
                            <Quote className="h-3 w-3 text-brand" />
                            CV Kanıt Alıntıları
                          </p>
                          {dim.evidence.map((ev, i) => (
                            <p
                              key={i}
                              className="text-xs italic text-navy border-l-2 border-brand pl-2.5"
                            >
                              &ldquo;{ev}&rdquo;
                            </p>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            </TabsContent>

            {/* B */}
            <TabsContent value="B">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(Object.entries(r.cv_quality || {}) as Array<[string, QualityDimension]>).map(([key, dim]) => (
                  <Card key={key}>
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between gap-2">
                        <CardTitle className="text-base">{QUALITY_LABELS[key] || key}</CardTitle>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              dim.status === "Güçlü"
                                ? "success"
                                : dim.status === "Orta"
                                  ? "default"
                                  : dim.status === "Geliştirilmeli"
                                    ? "warning"
                                    : "danger"
                            }
                          >
                            {dim.status}
                          </Badge>
                          <span className="font-display text-sm font-extrabold text-navy">
                            {dim.score}
                          </span>
                        </div>
                      </div>
                      <Progress
                        value={dim.score}
                        className="mt-2"
                        indicatorClassName={
                          dim.score >= 75
                            ? "bg-emerald-500"
                            : dim.score >= 55
                              ? "bg-brand"
                              : "bg-accent"
                        }
                      />
                    </CardHeader>
                    <CardContent className="space-y-2.5">
                      <p className="text-sm text-slate-600">{dim.note}</p>
                      {dim.evidence?.length > 0 && (
                        <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700 border border-slate-200/70">
                          {dim.evidence.map((ev, i) => (
                            <p key={i} className="italic">
                              • &ldquo;{ev}&rdquo;
                            </p>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            </TabsContent>

            {/* C */}
            <TabsContent value="C">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Mevcut Pozisyona Uygunluk</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {r.career_potential?.mevcut_pozisyona_uygunluk}
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Yönetici Potansiyeli & Uzaktan Çalışma</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm text-slate-600">
                    <div>
                      <p className="font-bold text-navy text-xs uppercase mb-0.5">
                        Yönetici Potansiyeli
                      </p>
                      <p>{r.career_potential?.yonetici_potansiyeli}</p>
                    </div>
                    <div>
                      <p className="font-bold text-navy text-xs uppercase mb-0.5">
                        Uzaktan Çalışma Fırsatları
                      </p>
                      <p>{r.career_potential?.uzaktan_calisma_firsatlari}</p>
                    </div>
                  </CardContent>
                </Card>
                <Card className="md:col-span-2">
                  <CardHeader>
                    <CardTitle className="text-base">Kariyer Rotaları</CardTitle>
                  </CardHeader>
                  <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    <div>
                      <Label className="block mb-2">Alternatif Meslekler</Label>
                      <div className="flex flex-wrap gap-1.5">
                        {(r.career_potential?.alternatif_meslekler || []).map((x) => (
                          <Badge key={x} variant="outline">{x}</Badge>
                        ))}
                      </div>
                    </div>
                    <div>
                      <Label className="block mb-2">Üst Pozisyonlar</Label>
                      <div className="flex flex-wrap gap-1.5">
                        {(r.career_potential?.ust_pozisyonlar || []).map((x) => (
                          <Badge key={x} variant="default">{x}</Badge>
                        ))}
                      </div>
                    </div>
                    <div>
                      <Label className="block mb-2">Uzmanlaşma Alanları</Label>
                      <div className="flex flex-wrap gap-1.5">
                        {(r.career_potential?.uzmanlasma_alanlari || []).map((x) => (
                          <Badge key={x} variant="accent">{x}</Badge>
                        ))}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            {/* D */}
            <TabsContent value="D">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(r.strengths || []).map((item, i) => (
                  <Card key={i} className="border-emerald-200/70">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between gap-2">
                        <CardTitle className="text-base flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                          {item.title}
                        </CardTitle>
                        <Badge variant="success">Etki: {item.impact}</Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-2.5">
                      <p className="text-sm text-slate-600">{item.detail}</p>
                      {item.evidence?.length > 0 && (
                        <div className="rounded-lg bg-emerald-50/60 border border-emerald-100 p-2.5 text-xs italic text-emerald-950">
                          {item.evidence.map((e, idx) => (
                            <p key={idx}>&ldquo;{e}&rdquo;</p>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            </TabsContent>

            {/* E */}
            <TabsContent value="E">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(r.improvements || []).map((item, i) => (
                  <Card key={i} className="border-amber-200/80">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between gap-2">
                        <CardTitle className="text-base">{item.title}</CardTitle>
                        <Badge variant={priorityBadgeVariant(item.priority)}>
                          Öncelik: {item.priority}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      <p className="text-sm text-slate-600">{item.detail}</p>
                      {item.evidence?.length > 0 && (
                        <p className="text-xs italic text-slate-500 border-l-2 border-accent pl-2.5">
                          {item.evidence[0]}
                        </p>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            </TabsContent>

            {/* F */}
            <TabsContent value="F">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Risk Matrisi ve Azaltma Önerileri</CardTitle>
                  <CardDescription>
                    İşe alım ve ATS eleme süreçlerinde dikkat edilmesi gereken noktalar
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Kategori</TableHead>
                        <TableHead>Seviye</TableHead>
                        <TableHead>Açıklama & Kanıt</TableHead>
                        <TableHead>Çözüm Önerisi</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(r.risk_analysis || []).length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={4} className="text-center text-slate-500 py-8">
                            Kritik risk tespit edilmedi.
                          </TableCell>
                        </TableRow>
                      ) : (
                        r.risk_analysis.map((risk, idx) => (
                          <TableRow key={idx}>
                            <TableCell className="font-semibold">{risk.category}</TableCell>
                            <TableCell>
                              <Badge variant={priorityBadgeVariant(risk.level)}>{risk.level}</Badge>
                            </TableCell>
                            <TableCell className="text-xs text-slate-600 max-w-sm">
                              <p>{risk.description}</p>
                              {risk.evidence?.[0] && (
                                <p className="italic text-slate-400 mt-1">
                                  &ldquo;{risk.evidence[0]}&rdquo;
                                </p>
                              )}
                            </TableCell>
                            <TableCell className="text-xs text-navy font-medium max-w-xs">
                              {risk.mitigation}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>

          {/* Previous analyses quick selector */}
          {analyses.length > 1 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Diğer Analiz Kayıtları</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {analyses.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setActive(a)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active.id === a.id
                        ? "border-brand bg-brand-light text-brand"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {formatDateTR(a.created_at, true)} • Uyum: {Math.round(a.career_fit_score)}
                  </button>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </AppShell>
  );
}
