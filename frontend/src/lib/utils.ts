import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDateTR(iso: string | null | undefined, includeTime = false): string {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    if (includeTime) {
      return new Intl.DateTimeFormat("tr-TR", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(d);
    }
    return new Intl.DateTimeFormat("tr-TR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(d);
  } catch {
    return "—";
  }
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, i);
  return `${value.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function sanitizeFileName(name: string): string {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  return (cleaned || "dosya.pdf").slice(0, 120);
}

export function scoreColorClass(score: number): string {
  if (score >= 80) return "text-emerald-700 bg-emerald-50 border-emerald-200";
  if (score >= 60) return "text-brand bg-brand-light border-brand-soft";
  if (score >= 40) return "text-amber-800 bg-accent-light border-amber-200";
  return "text-rose-700 bg-rose-50 border-rose-200";
}

export function priorityBadgeVariant(
  priority: "Yüksek" | "Orta" | "Düşük" | string
): "danger" | "warning" | "info" {
  if (priority === "Yüksek") return "danger";
  if (priority === "Orta") return "warning";
  return "info";
}

export function getInitials(name: string | null | undefined): string {
  if (!name) return "CV";
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "CV";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const FIELD_LABELS_TR: Record<string, string> = {
  full_name: "Ad Soyad",
  profession: "Meslek",
  specialization: "Uzmanlık Alanı",
  education: "Eğitim",
  work_experience: "İş Deneyimleri",
  work_durations: "Çalışma Süreleri",
  technical_skills: "Teknik Yetkinlikler",
  software_tools: "Yazılım ve Araçlar",
  certificates: "Sertifikalar",
  languages: "Yabancı Diller",
  projects: "Projeler",
  management_skills: "Yönetim Becerileri",
  soft_skills: "Kişisel Yetkinlikler",
};

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function extractErrorMessage(err: unknown, fallback = "Beklenmeyen bir hata oluştu."): string {
  if (typeof err === "string") return err;
  if (err && typeof err === "object") {
    if ("message" in err && typeof err.message === "string" && err.message.trim()) {
      return err.message;
    }
    if ("detail" in err && typeof err.detail === "string" && err.detail.trim()) {
      return err.detail;
    }
  }
  return fallback;
}
