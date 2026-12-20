"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Route,
  CheckCircle2,
  Circle,
  ExternalLink,
  Clock,
  Sparkles,
  AlertCircle,
  Target,
  BookOpen,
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
import { Alert, AlertDescription } from "@/components/ui/alert";
import { priorityBadgeVariant } from "@/lib/utils";
import type { CVVersionSummary, RoadmapItem, StoredRoadmap } from "@/lib/types";

export default function CareerRoadmapPage() {
  const [versions, setVersions] = useState<CVVersionSummary[]>([]);
  const [versionId, setVersionId] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [roadmaps, setRoadmaps] = useState<StoredRoadmap[]>([]);
  const [active, setActive] = useState<StoredRoadmap | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const [cvRes, rmRes] = await Promise.all([
      fetch("/api/cvs", { cache: "no-store" }),
      fetch("/api/roadmap", { cache: "no-store" }),
    ]);
    if (cvRes.ok) {
      const d = (await cvRes.json()) as { versions: CVVersionSummary[] };
      setVersions(d.versions || []);
      if (d.versions?.length) {
        setVersionId(d.versions[0].id);
        if (!targetRole && d.versions[0].profile_summary?.profession) {
          setTargetRole(d.versions[0].profile_summary.profession);
        }
      }
    }
    if (rmRes.ok) {
      const d = (await rmRes.json()) as { roadmaps: StoredRoadmap[] };
      setRoadmaps(d.roadmaps || []);
      if (d.roadmaps?.length) setActive(d.roadmaps[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!versionId) {
      setError("Önce bir CV sürümü seçin.");
      return;
    }
    setError(null);
    setGenerating(true);
    try {
      const res = await fetch("/api/roadmap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version_id: versionId,
          target_role: targetRole.trim() || null,
        }),
      });
      const data = (await res.json()) as { error?: string; roadmap?: StoredRoadmap };
      if (!res.ok || !data.roadmap) {
        setError(data.error || "Yol haritası oluşturulamadı.");
        return;
      }
      setActive(data.roadmap);
      setRoadmaps((prev) => [data.roadmap!, ...prev]);
    } catch {
      setError("Sunucuyla iletişim kurulamadı.");
    } finally {
      setGenerating(false);
    }
  }

  async function toggleItem(item: RoadmapItem) {
    if (!active) return;
    const nextCompleted = !item.completed;
    const res = await fetch("/api/roadmap", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roadmap_id: active.id,
        item_id: item.id,
        completed: nextCompleted,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { roadmap: StoredRoadmap };
      setActive(data.roadmap);
      setRoadmaps((prev) =>
        prev.map((rm) => (rm.id === data.roadmap.id ? data.roadmap : rm))
      );
    }
  }

  const allItems = active
    ? [
        ...(active.result.short_term || []),
        ...(active.result.mid_term || []),
        ...(active.result.long_term || []),
      ]
    : [];
  const completedCount = allItems.filter((i) => i.completed).length;
  const progressPct = allItems.length ? Math.round((completedCount / allItems.length) * 100) : 0;

  function renderItems(items: RoadmapItem[]) {
    if (!items.length) {
      return (
        <p className="text-sm text-slate-500 py-6 text-center">
          Bu dönem için öneri bulunamadı.
        </p>
      );
    }
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {items.map((item) => (
          <Card
            key={item.id}
            className={`transition-all ${
              item.completed ? "border-emerald-200 bg-emerald-50/30" : "bg-white"
            }`}
          >
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => toggleItem(item)}
                  className="flex items-start gap-2.5 text-left group"
                >
                  {item.completed ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <Circle className="h-5 w-5 text-slate-300 group-hover:text-brand shrink-0 mt-0.5" />
                  )}
                  <div>
                    <CardTitle
                      className={`text-base ${
                        item.completed ? "line-through text-slate-500" : "text-navy"
                      }`}
                    >
                      {item.title}
                    </CardTitle>
                    <p className="text-xs text-slate-500 mt-0.5">{item.category}</p>
                  </div>
                </button>
                <Badge variant={priorityBadgeVariant(item.priority)}>{item.priority}</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-xs sm:text-sm">
              <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3 space-y-2">
                <div>
                  <span className="font-bold text-navy text-xs uppercase tracking-wide">
                    Neden gerekli?
                  </span>
                  <p className="text-slate-600 mt-0.5 leading-relaxed">{item.why_needed}</p>
                </div>
                <div>
                  <span className="font-bold text-navy text-xs uppercase tracking-wide">
                    Beklenen fayda:
                  </span>
                  <p className="text-slate-600 mt-0.5 leading-relaxed">{item.expected_benefit}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <Badge variant="outline">
                  <Clock className="h-3 w-3" />
                  Tahmini Süre: {item.estimated_duration}
                </Badge>
                <span className="text-slate-500 font-medium">
                  Öncelik Seviyesi: <strong className="text-navy">{item.priority}</strong>
                </span>
              </div>

              {item.learning_resources?.length > 0 && (
                <div className="pt-1 space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1">
                    <BookOpen className="h-3.5 w-3.5 text-brand" />
                    Öğrenme Kaynakları
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {item.learning_resources.map((res, idx) => (
                      <a
                        key={`${res.name}-${idx}`}
                        href={res.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-brand-soft bg-brand-light px-2.5 py-1 text-xs font-semibold text-brand hover:bg-brand hover:text-white transition-colors"
                      >
                        {res.name}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <AppShell
      title="Kariyer Yol Haritası"
      subtitle="Hedef rolünüze göre 0–3, 3–6 ve 6–12 aylık takip edilebilir gelişim planı."
    >
      <Card className="mb-6">
        <CardContent className="p-5">
          <form onSubmit={handleGenerate} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-4 space-y-1.5">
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
              <Label>Hedef Rol / Pozisyon</Label>
              <Input
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="Örn: Kıdemli Veri Mühendisi"
              />
            </div>
            <div className="md:col-span-3">
              <Button type="submit" disabled={generating || !versionId} className="w-full">
                <Sparkles className="h-4 w-4" />
                {generating ? "Oluşturuluyor..." : "Yol Haritası Oluştur"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {error && (
        <Alert variant="danger" className="mb-6">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <AlertDescription className="flex flex-wrap items-center gap-2">
            <span>{error}</span>
            {error.includes("analizini") && (
              <Link href="/analysis" className="font-bold underline">
                CV Analizine Git →
              </Link>
            )}
          </AlertDescription>
        </Alert>
      )}

      {!active ? (
        <Card className="p-12 text-center">
          <Route className="h-12 w-12 text-brand mx-auto mb-3 opacity-80" />
          <h3 className="font-display text-lg font-bold text-navy">
            Henüz kariyer yol haritası oluşturulmadı
          </h3>
          <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
            Önce CV analizinizi tamamlayın, ardından hedef rolünüzü girerek kişiselleştirilmiş
            0–12 aylık aksiyon planınızı oluşturun.
          </p>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Progress Summary */}
          <Card className="bg-navy text-white border-navy-700">
            <CardContent className="p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1 max-w-2xl">
                  <Badge className="bg-accent text-navy border-accent">
                    <Target className="h-3.5 w-3.5" />
                    Hedef: {active.target_role}
                  </Badge>
                  <p className="text-sm text-navy-100 leading-relaxed pt-2">
                    {active.result.summary}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-navy-200 uppercase font-semibold">İlerleme</p>
                  <p className="font-display text-3xl font-extrabold text-accent">
                    %{progressPct}
                  </p>
                  <p className="text-xs text-navy-200">
                    {completedCount} / {allItems.length} adım tamamlandı
                  </p>
                </div>
              </div>
              <Progress value={progressPct} className="bg-white/15 h-3" indicatorClassName="bg-accent" />
            </CardContent>
          </Card>

          <Tabs defaultValue="short">
            <TabsList>
              <TabsTrigger value="short">
                Kısa Vade (0–3 Ay) • {active.result.short_term?.length || 0}
              </TabsTrigger>
              <TabsTrigger value="mid">
                Orta Vade (3–6 Ay) • {active.result.mid_term?.length || 0}
              </TabsTrigger>
              <TabsTrigger value="long">
                Uzun Vade (6–12 Ay) • {active.result.long_term?.length || 0}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="short">{renderItems(active.result.short_term || [])}</TabsContent>
            <TabsContent value="mid">{renderItems(active.result.mid_term || [])}</TabsContent>
            <TabsContent value="long">{renderItems(active.result.long_term || [])}</TabsContent>
          </Tabs>

          {roadmaps.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {roadmaps.map((rm) => (
                <button
                  key={rm.id}
                  type="button"
                  onClick={() => setActive(rm)}
                  className={`rounded-lg border px-3 py-1 text-xs font-semibold ${
                    active.id === rm.id
                      ? "border-brand bg-brand-light text-brand"
                      : "border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  {rm.target_role}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
