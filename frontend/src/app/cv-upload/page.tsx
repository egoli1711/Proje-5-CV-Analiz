"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  FileUp,
  FileText,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  ScanText,
  Plus,
  X,
  RefreshCw,
  ShieldAlert,
  ArrowRight,
  Eye,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FIELD_LABELS_TR, formatDateTR, formatFileSize } from "@/lib/utils";
import type {
  CVVersionDetail,
  CVVersionSummary,
  EducationItem,
  ExtractedCVProfile,
  LanguageItem,
  ProjectItem,
  WorkExperienceItem,
} from "@/lib/types";

function ConfidenceDot({ value }: { value?: number }) {
  if (value === undefined || value === null) return null;
  const pct = Math.round(value * 100);
  const cls =
    pct >= 75
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : pct >= 45
        ? "bg-accent-light text-accent-text border-amber-300"
        : "bg-rose-50 text-rose-700 border-rose-200";
  return (
    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${cls}`}>
      Güven: %{pct}
    </span>
  );
}

function TagEditor({
  label,
  fieldKey,
  confidence,
  values,
  onChange,
  placeholder,
}: {
  label: string;
  fieldKey: string;
  confidence?: number;
  values: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
}) {
  const [draft, setDraft] = useState("");

  function addItem() {
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (!values.some((v) => v.toLowerCase() === trimmed.toLowerCase())) {
      onChange([...values, trimmed]);
    }
    setDraft("");
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label>{label}</Label>
        <ConfidenceDot value={confidence} />
      </div>
      <div className="flex flex-wrap gap-1.5 min-h-[32px] rounded-xl border border-slate-200 bg-slate-50/70 p-2">
        {values.length === 0 ? (
          <span className="text-xs text-slate-400 px-1 py-0.5">Henüz kayıt yok</span>
        ) : (
          values.map((item, idx) => (
            <span
              key={`${fieldKey}-${item}-${idx}`}
              className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2.5 py-1 text-xs font-medium text-navy shadow-sm"
            >
              {item}
              <button
                type="button"
                onClick={() => onChange(values.filter((_, i) => i !== idx))}
                className="text-slate-400 hover:text-rose-600"
                aria-label={`${item} sil`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))
        )}
      </div>
      <div className="flex gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addItem();
            }
          }}
          placeholder={placeholder}
          className="h-9 text-xs"
        />
        <Button type="button" size="sm" variant="outline" onClick={addItem}>
          <Plus className="h-3.5 w-3.5" />
          Ekle
        </Button>
      </div>
    </div>
  );
}

export default function CVUploadPage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [versions, setVersions] = useState<CVVersionSummary[]>([]);
  const [selected, setSelected] = useState<CVVersionDetail | null>(null);
  const [formProfile, setFormProfile] = useState<ExtractedCVProfile | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [viewTab, setViewTab] = useState("form");

  const loadVersions = useCallback(async (selectId?: string) => {
    try {
      const res = await fetch("/api/cvs", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { versions: CVVersionSummary[] };
      setVersions(data.versions || []);
      const targetId = selectId || data.versions?.[0]?.id;
      if (targetId) {
        const detailRes = await fetch(`/api/cvs/${targetId}`, { cache: "no-store" });
        if (detailRes.ok) {
          const detailData = (await detailRes.json()) as { version: CVVersionDetail };
          setSelected(detailData.version);
          setFormProfile(detailData.version.parsed_profile);
        }
      } else {
        setSelected(null);
        setFormProfile(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadVersions();
  }, [loadVersions]);

  async function selectVersion(id: string) {
    setError(null);
    setSuccess(null);
    const res = await fetch(`/api/cvs/${id}`, { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { version: CVVersionDetail };
      setSelected(data.version);
      setFormProfile(data.version.parsed_profile);
    }
  }

  async function handleFileUpload(file: File | undefined | null) {
    if (!file) return;
    setError(null);
    setSuccess(null);

    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setError("Yalnızca .pdf uzantılı dosyalar kabul edilmektedir.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("Dosya boyutu maksimum 10 MB sınırını aşıyor.");
      return;
    }

    setUploading(true);
    setUploadProgress(15);
    const timer = setInterval(() => {
      setUploadProgress((p) => (p < 85 ? p + 12 : p));
    }, 350);

    try {
      const fd = new FormData();
      fd.append("file", file);
      if (selected?.document_id) {
        fd.append("document_id", selected.document_id);
      }

      const res = await fetch("/api/cvs", { method: "POST", body: fd });
      const data = (await res.json()) as { error?: string; version?: CVVersionDetail };
      if (!res.ok || !data.version) {
        setError(data.error || "CV yükleme başarısız oldu.");
        return;
      }

      setUploadProgress(100);
      setSuccess(
        `"${data.version.file_name}" (v${data.version.version_number}) başarıyla yüklendi ve ayrıştırıldı. Lütfen aşağıdaki 13 alanı kontrol edip onaylayın.`
      );
      await loadVersions(data.version.id);
      setViewTab("form");
    } catch {
      setError("Yükleme sırasında sunucu bağlantısı kesildi.");
    } finally {
      clearInterval(timer);
      setTimeout(() => {
        setUploading(false);
        setUploadProgress(0);
      }, 450);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Bu CV sürümünü ve fiziksel PDF dosyasını kalıcı olarak silmek istiyor musunuz?")) {
      return;
    }
    setError(null);
    setSuccess(null);
    const res = await fetch(`/api/cvs/${id}`, { method: "DELETE" });
    if (!res.ok) {
      setError("CV sürümü silinemedi.");
      return;
    }
    setSuccess("CV sürümü kalıcı olarak silindi.");
    await loadVersions();
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !formProfile) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/cvs/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parsed_profile: formProfile, confirm: true }),
      });
      const data = (await res.json()) as {
        error?: string;
        parsed_profile?: ExtractedCVProfile;
        confirmed_at?: string;
      };
      if (!res.ok) {
        setError(data.error || "Bilgiler kaydedilemedi.");
        return;
      }
      if (data.parsed_profile) {
        setFormProfile(data.parsed_profile);
        setSelected({
          ...selected,
          user_confirmed: true,
          confirmed_at: data.confirmed_at || new Date().toISOString(),
          parsed_profile: data.parsed_profile,
        });
      }
      setSuccess("13 alanlı CV profiliniz doğrulandı ve güvenli şekilde kaydedildi.");
      await loadVersions(selected.id);
    } catch {
      setError("Kaydetme sırasında bağlantı hatası oluştu.");
    } finally {
      setSaving(false);
    }
  }

  function updateField<K extends keyof ExtractedCVProfile>(
    key: K,
    value: ExtractedCVProfile[K]
  ) {
    setFormProfile((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  return (
    <AppShell
      title="CV Yükleme ve Doğrulama"
      subtitle="PDF özgeçmişinizi yükleyin, çoklu sürümleri yönetin ve çıkarılan 13 alanı onaylayın."
      activeCv={selected}
      actions={
        selected ? (
          <Link href="/analysis">
            <Button size="sm" variant="accent">
              <Sparkles className="h-4 w-4" />
              <span className="hidden sm:inline">Analize Geç</span>
            </Button>
          </Link>
        ) : null
      }
    >
      {error && (
        <Alert variant="danger" className="mb-5">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {success && (
        <Alert variant="success" className="mb-5">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <AlertDescription>{success}</AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Upload zone + Version list */}
        <div className="lg:col-span-4 space-y-5">
          {/* Drag & Drop PDF Zone */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">PDF Özgeçmiş Yükle</CardTitle>
              <CardDescription>Maksimum 10 MB • Sadece gerçek .pdf dosyaları</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  handleFileUpload(e.dataTransfer.files?.[0]);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition-all ${
                  dragOver
                    ? "border-brand bg-brand-light"
                    : "border-slate-300 bg-slate-50/70 hover:border-brand hover:bg-brand-light/40"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => handleFileUpload(e.target.files?.[0])}
                />
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-navy text-accent mb-3">
                  <FileUp className="h-6 w-6" />
                </div>
                <p className="text-sm font-bold text-navy">
                  PDF dosyasını sürükleyip bırakın
                </p>
                <p className="text-xs text-slate-500 mt-1">veya cihazınızdan seçmek için tıklayın</p>
              </div>

              {uploading && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold text-navy">
                    <span>Dosya yükleniyor ve ayrıştırılıyor...</span>
                    <span>%{uploadProgress}</span>
                  </div>
                  <Progress value={uploadProgress} />
                </div>
              )}

              {selected && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Yeni Sürüm Olarak Dosya Değiştir
                </Button>
              )}
            </CardContent>
          </Card>

          {/* Version History List */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">CV Sürüm Geçmişi</CardTitle>
              <CardDescription>{versions.length} kayıtlı sürüm</CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <p className="text-xs text-slate-400">Yükleniyor...</p>
              ) : versions.length === 0 ? (
                <p className="text-xs text-slate-500">Henüz yüklenmiş bir CV bulunmuyor.</p>
              ) : (
                <div className="space-y-2.5">
                  {versions.map((ver) => {
                    const active = selected?.id === ver.id;
                    return (
                      <div
                        key={ver.id}
                        onClick={() => selectVersion(ver.id)}
                        className={`cursor-pointer rounded-xl border p-3 transition-all ${
                          active
                            ? "border-brand bg-brand-light/70 shadow-sm"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <FileText className="h-4 w-4 text-brand shrink-0" />
                              <span className="text-xs font-bold text-navy truncate">
                                {ver.file_name}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-2">
                              <Badge variant="navy" className="text-[10px] py-0 px-2">
                                v{ver.version_number}
                              </Badge>
                              {ver.user_confirmed ? (
                                <Badge variant="success" className="text-[10px] py-0 px-2">
                                  Onaylı
                                </Badge>
                              ) : (
                                <Badge variant="warning" className="text-[10px] py-0 px-2">
                                  Onay Bekliyor
                                </Badge>
                              )}
                              {ver.ocr_used && (
                                <Badge variant="info" className="text-[10px] py-0 px-2">
                                  OCR
                                </Badge>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 mt-1.5">
                              {formatDateTR(ver.created_at, true)} •{" "}
                              {formatFileSize(ver.file_size_bytes)} • {ver.page_count} sayfa
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDelete(ver.id);
                            }}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                            title="Sürümü Sil"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: 13-Field Verification Form & Inline PDF Preview */}
        <div className="lg:col-span-8">
          {!selected || !formProfile ? (
            <Card className="h-full min-h-[420px] flex items-center justify-center p-10 text-center">
              <div className="max-w-md space-y-3">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-light text-brand">
                  <ScanText className="h-7 w-7" />
                </div>
                <h3 className="font-display text-lg font-bold text-navy">
                  Henüz seçili bir CV bulunmuyor
                </h3>
                <p className="text-sm text-slate-500 leading-relaxed">
                  Sol panelden PDF özgeçmişinizi yüklediğinizde, sistem 13 standart alanı otomatik
                  olarak çıkarır ve önizleme ile birlikte doğrulamanız için burada gösterir.
                </p>
              </div>
            </Card>
          ) : (
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      {selected.file_name}
                      <Badge variant="navy">v{selected.version_number}</Badge>
                    </CardTitle>
                    <CardDescription className="mt-1">
                      Yöntem:{" "}
                      <strong className="text-navy">
                        {selected.extraction_method === "ocr"
                          ? "OCR (Taranmış PDF)"
                          : selected.extraction_method === "hybrid"
                            ? "Hibrit (Metin + OCR)"
                            : "Doğrudan PDF Metin Çıkarma"}
                      </strong>{" "}
                      • {selected.page_count} sayfa • {formProfile.char_count || 0} karakter
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    {selected.ocr_used && (
                      <Badge variant="accent">
                        <ScanText className="h-3 w-3" />
                        OCR Kullanıldı
                      </Badge>
                    )}
                    {selected.user_confirmed ? (
                      <Badge variant="success">
                        <CheckCircle2 className="h-3 w-3" />
                        Doğrulandı
                      </Badge>
                    ) : (
                      <Badge variant="warning">Kontrol Önerilir</Badge>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Missing & Uncertain Field Warnings */}
                {(formProfile.missing_fields?.length > 0 ||
                  formProfile.uncertain_fields?.length > 0 ||
                  formProfile.ocr_note) && (
                  <Alert variant="warning">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-accent-text" />
                    <div className="space-y-1">
                      <AlertTitle className="text-xs font-bold uppercase tracking-wide">
                        Otomatik Ayrıştırma Uyarıları
                      </AlertTitle>
                      {formProfile.missing_fields?.length > 0 && (
                        <AlertDescription className="text-xs">
                          <strong>Eksik alanlar:</strong>{" "}
                          {formProfile.missing_fields
                            .map((k) => FIELD_LABELS_TR[k] || k)
                            .join(", ")}
                        </AlertDescription>
                      )}
                      {formProfile.uncertain_fields?.length > 0 && (
                        <AlertDescription className="text-xs">
                          <strong>Düşük güvenli (kontrol önerilen) alanlar:</strong>{" "}
                          {formProfile.uncertain_fields
                            .map((k) => FIELD_LABELS_TR[k] || k)
                            .join(", ")}
                        </AlertDescription>
                      )}
                      {formProfile.ocr_note && (
                        <AlertDescription className="text-xs">
                          <strong>OCR Notu:</strong> {formProfile.ocr_note}
                        </AlertDescription>
                      )}
                    </div>
                  </Alert>
                )}

                <Tabs value={viewTab} onValueChange={setViewTab}>
                  <TabsList>
                    <TabsTrigger value="form">13 Alan Doğrulama Formu</TabsTrigger>
                    <TabsTrigger value="preview">
                      <Eye className="h-3.5 w-3.5" />
                      PDF Önizleme
                    </TabsTrigger>
                    <TabsTrigger value="raw">Ham Metin</TabsTrigger>
                  </TabsList>

                  <TabsContent value="form">
                    <form onSubmit={handleSaveProfile} className="space-y-6">
                      {/* 1-3: Basic identity */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <Label htmlFor="f-name">1. Ad Soyad</Label>
                            <ConfidenceDot value={formProfile.field_confidence?.full_name} />
                          </div>
                          <Input
                            id="f-name"
                            value={formProfile.full_name || ""}
                            onChange={(e) => updateField("full_name", e.target.value)}
                            placeholder="Örn: Ayşe Yılmaz"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <Label htmlFor="f-prof">2. Meslek</Label>
                            <ConfidenceDot value={formProfile.field_confidence?.profession} />
                          </div>
                          <Input
                            id="f-prof"
                            value={formProfile.profession || ""}
                            onChange={(e) => updateField("profession", e.target.value)}
                            placeholder="Örn: Yazılım Geliştirici"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <Label htmlFor="f-spec">3. Uzmanlık Alanı</Label>
                            <ConfidenceDot value={formProfile.field_confidence?.specialization} />
                          </div>
                          <Input
                            id="f-spec"
                            value={formProfile.specialization || ""}
                            onChange={(e) => updateField("specialization", e.target.value)}
                            placeholder="Örn: Backend / Veri Bilimi"
                          />
                        </div>
                      </div>

                      {/* Contact & total duration (Field 6 summary) */}
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 rounded-xl bg-slate-50 p-4 border border-slate-200/70">
                        <div className="space-y-1">
                          <Label>E-posta</Label>
                          <Input
                            value={formProfile.contact_email || ""}
                            onChange={(e) => updateField("contact_email", e.target.value)}
                            placeholder="ornek@mail.com"
                            className="h-9 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>Telefon</Label>
                          <Input
                            value={formProfile.contact_phone || ""}
                            onChange={(e) => updateField("contact_phone", e.target.value)}
                            placeholder="+90 5xx ..."
                            className="h-9 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>Konum</Label>
                          <Input
                            value={formProfile.location || ""}
                            onChange={(e) => updateField("location", e.target.value)}
                            placeholder="İstanbul, Türkiye"
                            className="h-9 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>6. Toplam Süre (Yıl)</Label>
                          <Input
                            type="number"
                            step="0.5"
                            min="0"
                            value={formProfile.work_durations?.total_years ?? 0}
                            onChange={(e) => {
                              const years = Number(e.target.value || 0);
                              updateField("work_durations", {
                                ...(formProfile.work_durations || { entries: [] }),
                                total_years: years,
                                total_months: Math.round(years * 12),
                              });
                            }}
                            className="h-9 text-xs"
                          />
                        </div>
                      </div>

                      {/* 4. Education */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <Label>4. Eğitim Geçmişi ({formProfile.education?.length || 0})</Label>
                          <div className="flex items-center gap-2">
                            <ConfidenceDot value={formProfile.field_confidence?.education} />
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                updateField("education", [
                                  ...(formProfile.education || []),
                                  {
                                    institution: "",
                                    degree: "",
                                    field_of_study: "",
                                    start_date: "",
                                    end_date: "",
                                    raw_text: "",
                                  },
                                ])
                              }
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Eğitim Ekle
                            </Button>
                          </div>
                        </div>
                        {(formProfile.education || []).map((edu: EducationItem, idx: number) => (
                          <div
                            key={idx}
                            className="grid grid-cols-1 md:grid-cols-12 gap-2.5 rounded-xl border border-slate-200 p-3 bg-white"
                          >
                            <Input
                              className="md:col-span-4 h-9 text-xs"
                              placeholder="Üniversite / Kurum"
                              value={edu.institution || ""}
                              onChange={(e) => {
                                const next = [...formProfile.education];
                                next[idx] = { ...edu, institution: e.target.value };
                                updateField("education", next);
                              }}
                            />
                            <Input
                              className="md:col-span-3 h-9 text-xs"
                              placeholder="Derece (Lisans vb.)"
                              value={edu.degree || ""}
                              onChange={(e) => {
                                const next = [...formProfile.education];
                                next[idx] = { ...edu, degree: e.target.value };
                                updateField("education", next);
                              }}
                            />
                            <Input
                              className="md:col-span-3 h-9 text-xs"
                              placeholder="Bölüm"
                              value={edu.field_of_study || ""}
                              onChange={(e) => {
                                const next = [...formProfile.education];
                                next[idx] = { ...edu, field_of_study: e.target.value };
                                updateField("education", next);
                              }}
                            />
                            <div className="md:col-span-2 flex gap-1">
                              <Input
                                className="h-9 text-xs"
                                placeholder="Yıl"
                                value={edu.end_date || edu.start_date || ""}
                                onChange={(e) => {
                                  const next = [...formProfile.education];
                                  next[idx] = { ...edu, end_date: e.target.value };
                                  updateField("education", next);
                                }}
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateField(
                                    "education",
                                    formProfile.education.filter((_, i) => i !== idx)
                                  )
                                }
                                className="px-2 text-slate-400 hover:text-rose-600"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* 5. Work Experience */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <Label>
                            5. İş Deneyimleri ({formProfile.work_experience?.length || 0})
                          </Label>
                          <div className="flex items-center gap-2">
                            <ConfidenceDot value={formProfile.field_confidence?.work_experience} />
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                updateField("work_experience", [
                                  ...(formProfile.work_experience || []),
                                  {
                                    title: "",
                                    company: "",
                                    start_date: "",
                                    end_date: "",
                                    is_current: false,
                                    highlights: [],
                                    raw_text: "",
                                  },
                                ])
                              }
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Deneyim Ekle
                            </Button>
                          </div>
                        </div>
                        {(formProfile.work_experience || []).map(
                          (exp: WorkExperienceItem, idx: number) => (
                            <div
                              key={idx}
                              className="rounded-xl border border-slate-200 p-3 bg-white space-y-2"
                            >
                              <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                                <Input
                                  className="md:col-span-4 h-9 text-xs"
                                  placeholder="Pozisyon / Ünvan"
                                  value={exp.title || ""}
                                  onChange={(e) => {
                                    const next = [...formProfile.work_experience];
                                    next[idx] = { ...exp, title: e.target.value };
                                    updateField("work_experience", next);
                                  }}
                                />
                                <Input
                                  className="md:col-span-4 h-9 text-xs"
                                  placeholder="Şirket"
                                  value={exp.company || ""}
                                  onChange={(e) => {
                                    const next = [...formProfile.work_experience];
                                    next[idx] = { ...exp, company: e.target.value };
                                    updateField("work_experience", next);
                                  }}
                                />
                                <Input
                                  className="md:col-span-3 h-9 text-xs"
                                  placeholder="Dönem (Örn: 2022 - 2025)"
                                  value={
                                    exp.start_date || exp.end_date
                                      ? `${exp.start_date || ""} - ${exp.end_date || ""}`.trim()
                                      : ""
                                  }
                                  onChange={(e) => {
                                    const [s, en] = e.target.value.split("-").map((x) => x.trim());
                                    const next = [...formProfile.work_experience];
                                    next[idx] = {
                                      ...exp,
                                      start_date: s || "",
                                      end_date: en || "",
                                    };
                                    updateField("work_experience", next);
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateField(
                                      "work_experience",
                                      formProfile.work_experience.filter((_, i) => i !== idx)
                                    )
                                  }
                                  className="md:col-span-1 flex items-center justify-center text-slate-400 hover:text-rose-600"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </div>
                              <Textarea
                                className="min-h-[58px] text-xs"
                                placeholder="Sorumluluklar ve ölçülebilir başarılar (her satır bir madde)"
                                value={(exp.highlights || []).join("\n")}
                                onChange={(e) => {
                                  const next = [...formProfile.work_experience];
                                  next[idx] = {
                                    ...exp,
                                    highlights: e.target.value
                                      .split("\n")
                                      .map((s) => s.trim())
                                      .filter(Boolean),
                                  };
                                  updateField("work_experience", next);
                                }}
                              />
                            </div>
                          )
                        )}
                      </div>

                      {/* 7, 8, 9, 12, 13: Tag Editors */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <TagEditor
                          label="7. Teknik Yetkinlikler"
                          fieldKey="technical_skills"
                          confidence={formProfile.field_confidence?.technical_skills}
                          values={formProfile.technical_skills || []}
                          onChange={(next) => updateField("technical_skills", next)}
                          placeholder="Örn: Python, SQL, React (Enter)"
                        />
                        <TagEditor
                          label="8. Yazılım ve Araçlar"
                          fieldKey="software_tools"
                          confidence={formProfile.field_confidence?.software_tools}
                          values={formProfile.software_tools || []}
                          onChange={(next) => updateField("software_tools", next)}
                          placeholder="Örn: Docker, Git, Excel (Enter)"
                        />
                        <TagEditor
                          label="9. Sertifikalar"
                          fieldKey="certificates"
                          confidence={formProfile.field_confidence?.certificates}
                          values={formProfile.certificates || []}
                          onChange={(next) => updateField("certificates", next)}
                          placeholder="Örn: AWS Solutions Architect (Enter)"
                        />
                        <TagEditor
                          label="12. Yönetim Becerileri"
                          fieldKey="management_skills"
                          confidence={formProfile.field_confidence?.management_skills}
                          values={formProfile.management_skills || []}
                          onChange={(next) => updateField("management_skills", next)}
                          placeholder="Örn: Proje Yönetimi, Scrum (Enter)"
                        />
                        <div className="md:col-span-2">
                          <TagEditor
                            label="13. Kişisel Yetkinlikler"
                            fieldKey="soft_skills"
                            confidence={formProfile.field_confidence?.soft_skills}
                            values={formProfile.soft_skills || []}
                            onChange={(next) => updateField("soft_skills", next)}
                            placeholder="Örn: İletişim, Analitik Düşünme (Enter)"
                          />
                        </div>
                      </div>

                      {/* 10. Languages */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label>10. Yabancı Diller</Label>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              updateField("languages", [
                                ...(formProfile.languages || []),
                                { language: "", level: "" },
                              ])
                            }
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Dil Ekle
                          </Button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {(formProfile.languages || []).map((lang: LanguageItem, idx: number) => (
                            <div key={idx} className="flex gap-2">
                              <Input
                                className="h-9 text-xs"
                                placeholder="Dil (Örn: İngilizce)"
                                value={lang.language}
                                onChange={(e) => {
                                  const next = [...formProfile.languages];
                                  next[idx] = { ...lang, language: e.target.value };
                                  updateField("languages", next);
                                }}
                              />
                              <Input
                                className="h-9 text-xs w-32"
                                placeholder="Seviye (B2)"
                                value={lang.level || ""}
                                onChange={(e) => {
                                  const next = [...formProfile.languages];
                                  next[idx] = { ...lang, level: e.target.value };
                                  updateField("languages", next);
                                }}
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateField(
                                    "languages",
                                    formProfile.languages.filter((_, i) => i !== idx)
                                  )
                                }
                                className="text-slate-400 hover:text-rose-600"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* 11. Projects */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label>11. Projeler ({formProfile.projects?.length || 0})</Label>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              updateField("projects", [
                                ...(formProfile.projects || []),
                                { name: "", description: "", technologies: [] },
                              ])
                            }
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Proje Ekle
                          </Button>
                        </div>
                        {(formProfile.projects || []).map((proj: ProjectItem, idx: number) => (
                          <div
                            key={idx}
                            className="rounded-xl border border-slate-200 p-3 bg-white space-y-2"
                          >
                            <div className="flex gap-2">
                              <Input
                                className="h-9 text-xs font-semibold"
                                placeholder="Proje Adı"
                                value={proj.name}
                                onChange={(e) => {
                                  const next = [...formProfile.projects];
                                  next[idx] = { ...proj, name: e.target.value };
                                  updateField("projects", next);
                                }}
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateField(
                                    "projects",
                                    formProfile.projects.filter((_, i) => i !== idx)
                                  )
                                }
                                className="text-slate-400 hover:text-rose-600"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                            <Textarea
                              className="min-h-[54px] text-xs"
                              placeholder="Proje açıklaması ve katkınız"
                              value={proj.description || ""}
                              onChange={(e) => {
                                const next = [...formProfile.projects];
                                next[idx] = { ...proj, description: e.target.value };
                                updateField("projects", next);
                              }}
                            />
                          </div>
                        ))}
                      </div>

                      {/* Submit bar */}
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-slate-200">
                        <p className="text-xs text-slate-500">
                          Bilgileri onayladıktan sonra kanıta dayalı AI analizi çok daha isabetli
                          çalışır.
                        </p>
                        <div className="flex gap-2">
                          <Button type="submit" disabled={saving} variant="navy">
                            <CheckCircle2 className="h-4 w-4" />
                            {saving ? "Kaydediliyor..." : "Bilgileri Onayla ve Kaydet"}
                          </Button>
                          <Link href="/analysis">
                            <Button type="button">
                              Analize Geç
                              <ArrowRight className="h-4 w-4" />
                            </Button>
                          </Link>
                        </div>
                      </div>
                    </form>
                  </TabsContent>

                  <TabsContent value="preview">
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 h-[680px]">
                      <iframe
                        src={`/api/cvs/${selected.id}/file`}
                        title="CV PDF Önizleme"
                        className="w-full h-full"
                      />
                    </div>
                  </TabsContent>

                  <TabsContent value="raw">
                    <pre className="max-h-[560px] overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed scrollbar-thin">
                      {selected.raw_text || formProfile.raw_text_preview || "Metin bulunamadı."}
                    </pre>
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </AppShell>
  );
}
