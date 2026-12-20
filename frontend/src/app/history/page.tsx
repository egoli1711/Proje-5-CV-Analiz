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
  Legend,
  ResponsiveContainer,
} from "recharts";
import { History, GitCompareArrows, ArrowUpRight, ArrowDownRight, Minus } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTR } from "@/lib/utils";
import type { StoredAnalysis } from "@/lib/types";

interface CompareResponse {
  a: StoredAnalysis;
  b: StoredAnalysis;
  deltas: {
    career_fit: number;
    cv_quality: number;
    technical: number;
    market_competitiveness: number;
    growth_potential: number;
    ats: number;
  };
}

function DeltaBadge({ value }: { value: number }) {
  if (value > 0) {
    return (
      <Badge variant="success" className="text-[11px]">
        <ArrowUpRight className="h-3 w-3" />+{value}
      </Badge>
    );
  }
  if (value < 0) {
    return (
      <Badge variant="danger" className="text-[11px]">
        <ArrowDownRight className="h-3 w-3" />
        {value}
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="text-[11px]">
      <Minus className="h-3 w-3" />0
    </Badge>
  );
}

export default function HistoryPage() {
  const [analyses, setAnalyses] = useState<StoredAnalysis[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [comparison, setComparison] = useState<CompareResponse | null>(null);
  const [comparing, setComparing] = useState(false);

  useEffect(() => {
    fetch("/api/analysis", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { analyses: [] }))
      .then((d: { analyses: StoredAnalysis[] }) => setAnalyses(d.analyses || []))
      .catch(() => {});
  }, []);

  function toggleSelection(id: string) {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
    setComparison(null);
  }

  async function runCompare() {
    if (selectedIds.length !== 2) return;
    setComparing(true);
    try {
      const [idA, idB] = selectedIds;
      const res = await fetch(`/api/history/compare?a=${idA}&b=${idB}`, { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as CompareResponse;
        setComparison(data);
      }
    } finally {
      setComparing(false);
    }
  }

  const chartData = comparison
    ? [
        {
          metrik: "Kariyer Uyumu",
          A: comparison.a.career_fit_score,
          B: comparison.b.career_fit_score,
        },
        {
          metrik: "CV Kalitesi",
          A: comparison.a.cv_quality_score,
          B: comparison.b.cv_quality_score,
        },
        {
          metrik: "Teknik",
          A: comparison.a.technical_score,
          B: comparison.b.technical_score,
        },
        {
          metrik: "Piyasa Rekabeti",
          A: comparison.a.market_competitiveness_score,
          B: comparison.b.market_competitiveness_score,
        },
        {
          metrik: "Gelişim",
          A: comparison.a.growth_potential_score,
          B: comparison.b.growth_potential_score,
        },
        {
          metrik: "ATS",
          A: comparison.a.ats_score,
          B: comparison.b.ats_score,
        },
      ]
    : [];

  return (
    <AppShell
      title="Analiz Geçmişi"
      subtitle="Geçmiş CV analizlerinizi inceleyin ve herhangi iki kaydı yan yana karşılaştırın."
      actions={
        selectedIds.length === 2 ? (
          <Button size="sm" onClick={runCompare} disabled={comparing}>
            <GitCompareArrows className="h-4 w-4" />
            {comparing ? "Karşılaştırılıyor..." : "Seçili 2 Analizi Karşılaştır"}
          </Button>
        ) : null
      }
    >
      <Card className="mb-6">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <History className="h-4 w-4 text-brand" />
                Tüm Analiz Kayıtları ({analyses.length})
              </CardTitle>
              <CardDescription>
                Karşılaştırmak için tablodan herhangi 2 analizi işaretleyin.
              </CardDescription>
            </div>
            {selectedIds.length === 2 && (
              <Button size="sm" variant="accent" onClick={runCompare} disabled={comparing}>
                <GitCompareArrows className="h-4 w-4" />
                Yan Yana Karşılaştır
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">Seç</TableHead>
                <TableHead>Tarih</TableHead>
                <TableHead>CV Sürümü</TableHead>
                <TableHead>Motor</TableHead>
                <TableHead>Uyum</TableHead>
                <TableHead>Kalite</TableHead>
                <TableHead>Teknik</TableHead>
                <TableHead>ATS</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {analyses.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-slate-500 py-10 text-xs">
                    Henüz analiz geçmişiniz bulunmuyor.{" "}
                    <Link href="/analysis" className="text-brand font-bold underline">
                      İlk analizi başlatın →
                    </Link>
                  </TableCell>
                </TableRow>
              ) : (
                analyses.map((a) => {
                  const checked = selectedIds.includes(a.id);
                  return (
                    <TableRow
                      key={a.id}
                      onClick={() => toggleSelection(a.id)}
                      className={`cursor-pointer ${checked ? "bg-brand-light/60" : ""}`}
                    >
                      <TableCell>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {}}
                          className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
                        />
                      </TableCell>
                      <TableCell className="text-xs font-medium">
                        {formatDateTR(a.created_at, true)}
                      </TableCell>
                      <TableCell className="text-xs">
                        {a.cv_file_name || "CV"}{" "}
                        {a.version_number && <Badge variant="outline">v{a.version_number}</Badge>}
                      </TableCell>
                      <TableCell>
                        <Badge variant={a.analysis_mode === "llm" ? "accent" : "info"}>
                          {a.analysis_mode === "llm" ? "LLM" : "Yerel NLP"}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-bold">{Math.round(a.career_fit_score)}</TableCell>
                      <TableCell>{Math.round(a.cv_quality_score)}</TableCell>
                      <TableCell>{Math.round(a.technical_score)}</TableCell>
                      <TableCell>{Math.round(a.ats_score)}</TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Side-by-side comparison */}
      {comparison && (
        <div className="space-y-6 animate-fade-in">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: "Kariyer Uyumu", d: comparison.deltas.career_fit, a: comparison.a.career_fit_score, b: comparison.b.career_fit_score },
              { label: "CV Kalitesi", d: comparison.deltas.cv_quality, a: comparison.a.cv_quality_score, b: comparison.b.cv_quality_score },
              { label: "Teknik", d: comparison.deltas.technical, a: comparison.a.technical_score, b: comparison.b.technical_score },
              { label: "Piyasa Rekabeti", d: comparison.deltas.market_competitiveness, a: comparison.a.market_competitiveness_score, b: comparison.b.market_competitiveness_score },
              { label: "Gelişim", d: comparison.deltas.growth_potential, a: comparison.a.growth_potential_score, b: comparison.b.growth_potential_score },
              { label: "ATS Uyumu", d: comparison.deltas.ats, a: comparison.a.ats_score, b: comparison.b.ats_score },
            ].map((m) => (
              <Card key={m.label}>
                <CardContent className="p-4 text-center space-y-1.5">
                  <p className="text-[11px] font-semibold text-slate-500">{m.label}</p>
                  <p className="text-sm font-bold text-navy">
                    {Math.round(m.a)} → {Math.round(m.b)}
                  </p>
                  <DeltaBadge value={m.d} />
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Karşılaştırma Grafiği</CardTitle>
              <CardDescription>
                A: {formatDateTR(comparison.a.created_at, true)} • B:{" "}
                {formatDateTR(comparison.b.created_at, true)}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 16, left: -16, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="metrik" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="A" name="Analiz A" fill="#0B1F3A" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="B" name="Analiz B" fill="#1E6FFF" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
