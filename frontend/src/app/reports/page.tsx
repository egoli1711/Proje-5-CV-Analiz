"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  FileText,
  Download,
  Eye,
  Printer,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  FilePlus2,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTR, formatFileSize } from "@/lib/utils";
import type { CVVersionSummary, StoredReport } from "@/lib/types";

const REPORT_16_SECTIONS = [
  "1. Kurumsal Kapak Sayfası",
  "2. Yönetici Özeti ve Temel Bulgular",
  "3. Kullanıcı Profil ve İletişim Özeti",
  "4. Genel Kariyer Skor Kartı",
  "5. Mesleki Yetkinlik Analizi (6 Boyut)",
  "6. CV Kalitesi ve ATS Uyumluluk Değerlendirmesi",
  "7. Kariyer Potansiyeli ve Hedef Roller",
  "8. Kanıta Dayalı Güçlü Yönler",
  "9. Geliştirilmesi Gereken Alanlar",
  "10. İş Piyasası Risk Analizi Matrisi",
  "11. Canlı Piyasa Araştırması Özeti",
  "12. Talep Edilen Beceriler ve İlan Bulguları",
  "13. CV ve Piyasa Beceri Karşılaştırması",
  "14. Kısa, Orta ve Uzun Vadeli Kariyer Yol Haritası",
  "15. Görsel Performans ve Dağılım Grafikleri",
  "16. Önerilen Kaynaklar ve Metodoloji Notu",
];

export default function ReportsPage() {
  const [versions, setVersions] = useState<CVVersionSummary[]>([]);
  const [reports, setReports] = useState<StoredReport[]>([]);
  const [versionId, setVersionId] = useState("");
  const [title, setTitle] = useState("");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [previewReport, setPreviewReport] = useState<StoredReport | null>(null);

  const loadData = useCallback(async () => {
    const [cvRes, repRes] = await Promise.all([
      fetch("/api/cvs", { cache: "no-store" }),
      fetch("/api/reports", { cache: "no-store" }),
    ]);
    if (cvRes.ok) {
      const d = (await cvRes.json()) as { versions: CVVersionSummary[] };
      setVersions(d.versions || []);
      if (d.versions?.length) setVersionId(d.versions[0].id);
    }
    if (repRes.ok) {
      const d = (await repRes.json()) as { reports: StoredReport[] };
      setReports(d.reports || []);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!versionId) {
      setError("PDF raporu oluşturmak için bir CV sürümü seçin.");
      return;
    }
    setError(null);
    setSuccess(null);
    setGenerating(true);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version_id: versionId,
          report_title: title.trim() || null,
        }),
      });
      const data = (await res.json()) as { error?: string; report?: StoredReport };
      if (!res.ok || !data.report) {
        setError(data.error || "PDF raporu oluşturulamadı.");
        return;
      }
      setReports((prev) => [data.report!, ...prev]);
      setSuccess(`"${data.report.title}" başarıyla oluşturuldu ve arşivinize eklendi.`);
      setTitle("");
    } catch {
      setError("Rapor servisi ile bağlantı kurulamadı.");
    } finally {
      setGenerating(false);
    }
  }

  function handlePrint(report: StoredReport) {
    const win = window.open(`/api/reports/${report.id}/download?inline=1`, "_blank");
    if (win) {
      win.focus();
    }
  }

  return (
    <AppShell
      title="PDF Rapor Merkezi"
      subtitle="16 bölümlük kurumsal A4 Türkçe kariyer analiz raporları oluşturun, önizleyin ve indirin."
    >
      {/* Generator */}
      <Card className="mb-6">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <FilePlus2 className="h-5 w-5 text-brand" />
            Profesyonel A4 PDF Raporu Oluştur
          </CardTitle>
          <CardDescription>
            Seçtiğiniz CV sürümüne ait son analiz, piyasa araştırması, beceri karşılaştırması ve
            yol haritası tek bir kurumsal belgede birleştirilir.
          </CardDescription>
        </CardHeader>
        <CardContent>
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
              <Label>Rapor Başlığı (Opsiyonel)</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Örn: 2026 Kariyer Değerlendirme Raporu"
              />
            </div>
            <div className="md:col-span-3">
              <Button
                type="submit"
                disabled={generating || !versionId}
                variant="navy"
                className="w-full"
              >
                <Sparkles className="h-4 w-4 text-accent" />
                {generating ? "Rapor Üretiliyor..." : "PDF Raporu Oluştur"}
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
            {error.includes("analiz") && (
              <Link href="/analysis" className="font-bold underline">
                Analiz Başlat →
              </Link>
            )}
          </AlertDescription>
        </Alert>
      )}
      {success && (
        <Alert variant="success" className="mb-6">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <AlertDescription>{success}</AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Archive Table */}
        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle className="text-base">Rapor Arşiviniz ({reports.length})</CardTitle>
            <CardDescription>
              Tüm raporlar yalnızca sizin hesabınıza özel gizli alanda saklanır.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Rapor Adı</TableHead>
                  <TableHead>CV Sürümü</TableHead>
                  <TableHead>Boyut</TableHead>
                  <TableHead>Tarih</TableHead>
                  <TableHead className="text-right">İşlemler</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {reports.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-slate-500 py-10 text-xs">
                      Henüz oluşturulmuş bir PDF raporu bulunmuyor.
                    </TableCell>
                  </TableRow>
                ) : (
                  reports.map((rep) => (
                    <TableRow key={rep.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-brand shrink-0" />
                          <span className="font-semibold text-sm text-navy">{rep.title}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        {rep.version_number ? (
                          <Badge variant="outline">v{rep.version_number}</Badge>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">
                        {formatFileSize(rep.file_size_bytes)} • {rep.page_count} s.
                      </TableCell>
                      <TableCell className="text-xs text-slate-500">
                        {formatDateTR(rep.created_at, true)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setPreviewReport(rep)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Önizle
                          </Button>
                          <a href={`/api/reports/${rep.id}/download`}>
                            <Button size="sm" variant="default">
                              <Download className="h-3.5 w-3.5" />
                              İndir
                            </Button>
                          </a>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handlePrint(rep)}
                            title="Yazdır"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* 16 Sections Checklist */}
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="text-base">Rapor İçerik Standardı</CardTitle>
            <CardDescription>Her A4 PDF belgesine dahil edilen 16 kurumsal bölüm</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-xs text-slate-700">
              {REPORT_16_SECTIONS.map((sec) => (
                <li key={sec} className="flex items-start gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{sec}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      {/* Preview Dialog */}
      <Dialog open={Boolean(previewReport)} onOpenChange={(o) => !o && setPreviewReport(null)}>
        <DialogContent
          className="p-4 sm:p-5 max-w-5xl"
          onClose={() => setPreviewReport(null)}
        >
          <DialogHeader>
            <DialogTitle>{previewReport?.title}</DialogTitle>
          </DialogHeader>
          {previewReport && (
            <div className="space-y-3">
              <div className="h-[72vh] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                <iframe
                  src={`/api/reports/${previewReport.id}/download?inline=1`}
                  title={previewReport.title}
                  className="w-full h-full"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={() => handlePrint(previewReport)}>
                  <Printer className="h-3.5 w-3.5" />
                  Yeni Sekmede Yazdır
                </Button>
                <a href={`/api/reports/${previewReport.id}/download`}>
                  <Button size="sm">
                    <Download className="h-3.5 w-3.5" />
                    PDF İndir
                  </Button>
                </a>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
