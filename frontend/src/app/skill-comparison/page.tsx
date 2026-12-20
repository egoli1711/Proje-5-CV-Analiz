"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  GitCompareArrows,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  BookOpen,
  TrendingUp,
  Info,
  ArrowRight,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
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
import type { CVVersionSummary, StoredComparison, StoredMarketResearch } from "@/lib/types";

export default function SkillComparisonPage() {
  const [versions, setVersions] = useState<CVVersionSummary[]>([]);
  const [runs, setRuns] = useState<StoredMarketResearch[]>([]);
  const [comparisons, setComparisons] = useState<StoredComparison[]>([]);
  const [active, setActive] = useState<StoredComparison | null>(null);

  const [versionId, setVersionId] = useState("");
  const [runId, setRunId] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const [cvRes, mrRes, cmpRes] = await Promise.all([
      fetch("/api/cvs", { cache: "no-store" }),
      fetch("/api/market-research", { cache: "no-store" }),
      fetch("/api/comparison", { cache: "no-store" }),
    ]);
    if (cvRes.ok) {
      const d = (await cvRes.json()) as { versions: CVVersionSummary[] };
      setVersions(d.versions || []);
      if (d.versions?.length) setVersionId(d.versions[0].id);
    }
    if (mrRes.ok) {
      const d = (await mrRes.json()) as { runs: StoredMarketResearch[] };
      setRuns(d.runs || []);
      if (d.runs?.length) setRunId(d.runs[0].id);
    }
    if (cmpRes.ok) {
      const d = (await cmpRes.json()) as { comparisons: StoredComparison[] };
      setComparisons(d.comparisons || []);
      if (d.comparisons?.length) setActive(d.comparisons[0]);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function runComparison() {
    if (!versionId || !runId) {
      setError("Karşılaştırma için hem bir CV sürümü hem de bir piyasa araştırması seçin.");
      return;
    }
    setError(null);
    setRunning(true);
    try {
      const res = await fetch("/api/comparison", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version_id: versionId, research_run_id: runId }),
      });
      const data = (await res.json()) as { error?: string; comparison?: StoredComparison };
      if (!res.ok || !data.comparison) {
        setError(data.error || "Beceri karşılaştırması başarısız oldu.");
        return;
      }
      setActive(data.comparison);
      setComparisons((prev) => [data.comparison!, ...prev]);
    } catch {
      setError("Karşılaştırma servisine erişilemedi.");
    } finally {
      setRunning(false);
    }
  }

  const r = active?.result;

  const chartData = r
    ? [
        { kategori: "Mevcut", adet: r.existing_skills?.length || 0 },
        { kategori: "Piyasa Talebi", adet: r.market_demanded_skills?.length || 0 },
        { kategori: "Eksik", adet: r.missing_skills?.length || 0 },
        { kategori: "Avantaj", adet: r.advantage_skills?.length || 0 },
        { kategori: "Öncelikli Öğrenme", adet: r.priority_learning_topics?.length || 0 },
      ]
    : [];

  return (
    <AppShell
      title="Beceri Karşılaştırması"
      subtitle="CV yetkinlikleriniz ile canlı piyasa talepleri arasındaki uyum ve eksiklik analizi."
      actions={
        active ? (
          <Link href="/career-roadmap">
            <Button size="sm" variant="accent">
              Yol Haritası Oluştur
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        ) : null
      }
    >
      <Card className="mb-6">
        <CardContent className="p-5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-5 space-y-1.5">
              <Label>CV Sürümü</Label>
              <Select value={versionId} onChange={(e) => setVersionId(e.target.value)}>
                {versions.length === 0 ? (
                  <option value="">Henüz CV yok</option>
                ) : (
                  versions.map((v) => (
                    <option key={v.id} value={v.id}>
                      v{v.version_number} — {v.file_name}
                    </option>
                  ))
                )}
              </Select>
            </div>
            <div className="md:col-span-5 space-y-1.5">
              <Label>Piyasa Araştırması Kaydı</Label>
              <Select value={runId} onChange={(e) => setRunId(e.target.value)}>
                {runs.length === 0 ? (
                  <option value="">Henüz araştırma yok</option>
                ) : (
                  runs.map((run) => (
                    <option key={run.id} value={run.id}>
                      {run.query} ({run.location}) — {formatDateTR(run.fetched_at)}
                    </option>
                  ))
                )}
              </Select>
            </div>
            <div className="md:col-span-2">
              <Button
                className="w-full"
                onClick={runComparison}
                disabled={running || !versionId || !runId}
              >
                <GitCompareArrows className="h-4 w-4" />
                {running ? "Hesaplanıyor..." : "Karşılaştır"}
              </Button>
            </div>
          </div>

          {(!versionId || !runId) && (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-accent-light px-4 py-3 text-xs text-accent-text">
              <span>Karşılaştırma yapabilmek için hem CV hem de piyasa araştırması gereklidir.</span>
              <Link href="/cv-upload" className="font-bold underline">
                CV Yükle →
              </Link>
              <Link href="/market-research" className="font-bold underline">
                Piyasa Araştır →
              </Link>
            </div>
          )}
        </CardContent>
      </Card>

      {error && (
        <Alert variant="danger" className="mb-6">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {!active || !r ? (
        <Card className="p-12 text-center">
          <GitCompareArrows className="h-12 w-12 text-brand mx-auto mb-3 opacity-80" />
          <h3 className="font-display text-lg font-bold text-navy">
            Henüz beceri karşılaştırması oluşturulmadı
          </h3>
          <p className="text-sm text-slate-500 mt-1">
            CV sürümünüzü ve bir piyasa araştırmasını seçerek eşleşme skorunuzu hesaplayın.
          </p>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Match Score Banner & Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card className="lg:col-span-5 bg-navy text-white border-navy-700">
              <CardContent className="p-6 flex flex-col justify-between h-full space-y-5">
                <div>
                  <Badge className="bg-accent text-navy border-accent mb-3">
                    Eşleşme Analizi
                  </Badge>
                  <p className="text-xs text-navy-200 uppercase font-semibold tracking-wider">
                    Piyasa Beceri Eşleşme Oranı
                  </p>
                  <p className="font-display text-5xl font-extrabold text-white mt-1">
                    %{Math.round(active.match_score)}
                  </p>
                  <Progress
                    value={active.match_score}
                    className="mt-4 bg-white/15 h-3"
                    indicatorClassName="bg-accent"
                  />
                </div>
                <p className="text-xs text-navy-100 leading-relaxed">
                  {r.comparison_note ||
                    "CV'nizdeki yetkinlikler seçili piyasa araştırmasında geçen taleplerle karşılaştırıldı."}
                </p>
              </CardContent>
            </Card>

            <Card className="lg:col-span-7">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Beceri Dağılım Özeti</CardTitle>
                <CardDescription>
                  Mevcut, talep edilen, eksik ve avantaj sağlayan yetkinlik adetleri
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 8, right: 16, left: -16, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="kategori" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="adet" name="Adet" fill="#1E6FFF" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* 5 Clear Columns */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            {/* 1. Mevcut */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Mevcut Beceriler
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-1.5">
                {r.existing_skills?.length ? (
                  r.existing_skills.map((s) => (
                    <Badge key={s} variant="success" className="text-[11px]">
                      {s}
                    </Badge>
                  ))
                ) : (
                  <p className="text-xs text-slate-400">Kayıt yok</p>
                )}
              </CardContent>
            </Card>

            {/* 2. Piyasa */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-1.5">
                  <TrendingUp className="h-4 w-4 text-brand" />
                  Piyasada Talep Edilenler
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-1.5">
                {r.market_demanded_skills?.length ? (
                  r.market_demanded_skills.map((s) => (
                    <Badge key={s} variant="default" className="text-[11px]">
                      {s}
                    </Badge>
                  ))
                ) : (
                  <p className="text-xs text-slate-400">Canlı talep verisi yok</p>
                )}
              </CardContent>
            </Card>

            {/* 3. Eksik */}
            <Card className="border-rose-200/80">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-1.5">
                  <AlertCircle className="h-4 w-4 text-rose-600" />
                  Eksik Beceriler
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {r.missing_skills?.length ? (
                  r.missing_skills.map((m) => (
                    <div
                      key={m.skill}
                      className="flex items-center justify-between gap-1 rounded-lg bg-rose-50/70 px-2 py-1.5 border border-rose-100"
                    >
                      <span className="text-xs font-semibold text-navy truncate">{m.skill}</span>
                      <Badge variant={priorityBadgeVariant(m.priority)} className="text-[10px]">
                        {m.priority}
                      </Badge>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-400">Kritik eksiklik görünmüyor</p>
                )}
              </CardContent>
            </Card>

            {/* 4. Avantaj */}
            <Card className="border-amber-200/80">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-accent-text" />
                  Avantaj Sağlayanlar
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-1.5">
                {r.advantage_skills?.length ? (
                  r.advantage_skills.map((s) => (
                    <Badge key={s} variant="accent" className="text-[11px]">
                      {s}
                    </Badge>
                  ))
                ) : (
                  <p className="text-xs text-slate-400">Kayıt yok</p>
                )}
              </CardContent>
            </Card>

            {/* 5. Öncelikli Öğrenme */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-1.5">
                  <BookOpen className="h-4 w-4 text-navy" />
                  Öncelikli Öğrenme
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5">
                {r.priority_learning_topics?.length ? (
                  r.priority_learning_topics.map((topic, i) => (
                    <p key={topic} className="text-xs font-medium text-navy">
                      {i + 1}. {topic}
                    </p>
                  ))
                ) : (
                  <p className="text-xs text-slate-400">Kayıt yok</p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Evidence Mapping Table */}
          {r.evidence_map && Object.keys(r.evidence_map).length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Info className="h-4 w-4 text-brand" />
                  Kanıt Eşleştirme Tablosu
                </CardTitle>
                <CardDescription>
                  Her bir becerinin CV veya piyasa ilanlarındaki dayanağı
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Beceri</TableHead>
                      <TableHead>Kanıt / Açıklama</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {Object.entries(r.evidence_map).map(([skill, note]) => (
                      <TableRow key={skill}>
                        <TableCell className="font-bold text-xs">{skill}</TableCell>
                        <TableCell className="text-xs text-slate-600">{note}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {comparisons.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {comparisons.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActive(c)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                    active.id === c.id
                      ? "border-brand bg-brand-light text-brand"
                      : "border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  {c.research_query || "Araştırma"} • %{Math.round(c.match_score)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
