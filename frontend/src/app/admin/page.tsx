"use client";

import React, { useEffect, useState } from "react";
import {
  ShieldAlert,
  Users,
  FileText,
  Sparkles,
  Server,
  Database,
  CheckCircle2,
  XCircle,
  TrendingUp,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTR } from "@/lib/utils";
import type { AuditLogRecord } from "@/lib/types";

interface AdminOverview {
  metrics: {
    total_users: number;
    seed_users: number;
    ai_consent_users: number;
    total_cvs: number;
    total_analyses: number;
    total_market_runs: number;
    total_job_listings: number;
    total_comparisons: number;
    total_roadmaps: number;
    total_reports: number;
  };
  system: {
    data_mode: "local" | "supabase";
    supabase_configured: boolean;
    fastapi_health: {
      reachable: boolean;
      status: string;
      version?: string;
      ocr_available?: boolean;
      llm_provider?: string | null;
      analysis_mode_default?: string;
      error?: string;
    };
  };
  users: Array<{
    id: string;
    email: string;
    full_name: string;
    role: string;
    kvkk_ai_consent: boolean;
    is_local_seed: boolean;
    created_at: string;
  }>;
  recent_audit_logs: AuditLogRecord[];
}

export default function AdminPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/overview", { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 403) {
          setForbidden(true);
          return null;
        }
        if (!res.ok) return null;
        return (await res.json()) as AdminOverview;
      })
      .then((d) => {
        if (d) setData(d);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell
      title="Yönetici Paneli"
      subtitle="Platform istatistikleri, servis sağlığı, depolama modu ve denetim günlükleri."
    >
      {forbidden ? (
        <Alert variant="danger">
          <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
          <div>
            <AlertTitle>Erişim Reddedildi (403)</AlertTitle>
            <AlertDescription>
              Bu alana yalnızca <strong>admin</strong> rolüne sahip sistem yöneticileri erişebilir.
            </AlertDescription>
          </div>
        </Alert>
      ) : loading || !data ? (
        <p className="text-sm text-slate-500">Yönetici verileri yükleniyor...</p>
      ) : (
        <div className="space-y-6">
          {/* System Health Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Server className="h-4 w-4 text-brand" />
                  FastAPI Analiz Servisi Durumu
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex items-center gap-2">
                  {data.system.fastapi_health.reachable ? (
                    <Badge variant="success">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Çevrimiçi (v{data.system.fastapi_health.version || "1.0"})
                    </Badge>
                  ) : (
                    <Badge variant="danger">
                      <XCircle className="h-3.5 w-3.5" />
                      Çevrimdışı
                    </Badge>
                  )}
                  <Badge variant="outline">
                    OCR: {data.system.fastapi_health.ocr_available ? "Aktif" : "Yok"}
                  </Badge>
                  <Badge variant="accent">
                    Varsayılan:{" "}
                    {data.system.fastapi_health.llm_provider
                      ? `LLM (${data.system.fastapi_health.llm_provider})`
                      : "Yerel NLP Rubrik"}
                  </Badge>
                </div>
                {data.system.fastapi_health.error && (
                  <p className="text-xs text-rose-600">{data.system.fastapi_health.error}</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Database className="h-4 w-4 text-brand" />
                  Veritabanı ve Depolama Modu
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-2 text-sm">
                <Badge variant={data.system.data_mode === "supabase" ? "success" : "info"}>
                  Aktif Mod: {data.system.data_mode === "supabase" ? "Supabase" : "Yerel SQLite"}
                </Badge>
                <Badge variant="outline">
                  Supabase Yapılandırması:{" "}
                  {data.system.supabase_configured ? "Mevcut" : "Tanımlı Değil"}
                </Badge>
                <Badge variant="warning">
                  KVKK AI Rızalı Kullanıcı: {data.metrics.ai_consent_users} /{" "}
                  {data.metrics.total_users}
                </Badge>
              </CardContent>
            </Card>
          </div>

          {/* Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: "Toplam Kullanıcı", val: data.metrics.total_users, icon: Users },
              { label: "Yüklenen CV Sürümü", val: data.metrics.total_cvs, icon: FileText },
              { label: "Çalıştırılan Analiz", val: data.metrics.total_analyses, icon: Sparkles },
              { label: "Piyasa Araştırması", val: data.metrics.total_market_runs, icon: TrendingUp },
              { label: "Kaydedilen İlan", val: data.metrics.total_job_listings, icon: TrendingUp },
              { label: "Beceri Karşılaştırması", val: data.metrics.total_comparisons, icon: Sparkles },
              { label: "Yol Haritası", val: data.metrics.total_roadmaps, icon: FileText },
              { label: "Üretilen PDF Rapor", val: data.metrics.total_reports, icon: FileText },
            ].map((m) => {
              const Icon = m.icon;
              return (
                <Card key={m.label}>
                  <CardContent className="p-4 flex items-center justify-between">
                    <div>
                      <p className="text-[11px] font-semibold text-slate-500">{m.label}</p>
                      <p className="font-display text-2xl font-extrabold text-navy mt-0.5">
                        {m.val}
                      </p>
                    </div>
                    <Icon className="h-5 w-5 text-brand/70" />
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Users Table */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Kayıtlı Kullanıcılar</CardTitle>
              <CardDescription>
                Yerel test hesapları açıkça etiketlenmiştir.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ad Soyad</TableHead>
                    <TableHead>E-posta</TableHead>
                    <TableHead>Rol</TableHead>
                    <TableHead>KVKK AI Rızası</TableHead>
                    <TableHead>Kayıt Tarihi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.users.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell className="font-semibold text-xs">
                        {u.full_name}{" "}
                        {u.is_local_seed && (
                          <Badge variant="warning" className="ml-1 text-[10px]">
                            Yerel Test
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">{u.email}</TableCell>
                      <TableCell>
                        <Badge variant={u.role === "admin" ? "navy" : "outline"}>{u.role}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={u.kvkk_ai_consent ? "success" : "danger"}>
                          {u.kvkk_ai_consent ? "Onaylı" : "Yok"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-slate-500">
                        {formatDateTR(u.created_at, true)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Audit Logs */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Son Denetim Günlükleri (Audit Logs)</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Zaman</TableHead>
                    <TableHead>İşlem</TableHead>
                    <TableHead>Kaynak</TableHead>
                    <TableHead>Detay</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.recent_audit_logs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTR(log.created_at, true)}
                      </TableCell>
                      <TableCell>
                        <Badge variant="default" className="text-[10px]">
                          {log.action}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs font-medium">{log.resource_type}</TableCell>
                      <TableCell className="text-[11px] text-slate-500 max-w-md truncate">
                        {JSON.stringify(log.metadata)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
