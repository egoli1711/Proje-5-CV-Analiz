"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  User as UserIcon,
  ShieldCheck,
  Download,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Save,
  FileUp,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { KvkkModal } from "@/components/layout/kvkk-modal";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDateTR } from "@/lib/utils";
import type { AuthUser, ConsentRecord, ConsentType } from "@/lib/types";

export default function SettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [consents, setConsents] = useState<Record<ConsentType, ConsentRecord | null>>({
    data_processing: null,
    ai_transfer: null,
    market_matching: null,
  });

  const [fullName, setFullName] = useState("");
  const [profession, setProfession] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [kvkkOpen, setKvkkOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    fetch("/api/settings", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { user: AuthUser; consents: Record<ConsentType, ConsentRecord | null> } | null) => {
        if (!d) return;
        setUser(d.user);
        setFullName(d.user.full_name || "");
        setProfession(d.user.profession || "");
        setTargetRole(d.user.target_role || "");
        if (d.consents) setConsents(d.consents);
      })
      .catch(() => {});
  }, []);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName,
          profession: profession || null,
          target_role: targetRole || null,
        }),
      });
      const data = (await res.json()) as { error?: string; user?: AuthUser };
      if (!res.ok) {
        setError(data.error || "Profil güncellenemedi.");
        return;
      }
      if (data.user) setUser(data.user);
      setMessage("Profil bilgileriniz başarıyla kaydedildi.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleConsent(type: ConsentType, nextVal: boolean) {
    setMessage(null);
    setError(null);
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ consents: { [type]: nextVal } }),
    });
    const data = (await res.json()) as {
      error?: string;
      consents?: Record<ConsentType, ConsentRecord | null>;
    };
    if (!res.ok) {
      setError(data.error || "Rıza durumu güncellenemedi.");
      return;
    }
    if (data.consents) setConsents(data.consents);
    setMessage("KVKK rıza tercihiniz zaman damgasıyla kaydedildi.");
  }

  async function handleDeleteAccount() {
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch("/api/settings", { method: "DELETE" });
      if (!res.ok) {
        setError("Hesap silme işlemi tamamlanamadı.");
        return;
      }
      router.replace("/");
    } finally {
      setDeleting(false);
    }
  }

  const consentItems: Array<{
    key: ConsentType;
    title: string;
    desc: string;
  }> = [
    {
      key: "data_processing",
      title: "Veri İşleme İzni",
      desc: "CV dosyanızın ve profil bilgilerinizin kariyer analizi amacıyla işlenmesi.",
    },
    {
      key: "ai_transfer",
      title: "Yapay Zekâ (LLM) Aktarımı ve Analiz Rızası",
      desc: "CV metninizin AI analiz motoruyla değerlendirilmesi. Kapatıldığında analiz başlatılamaz.",
    },
    {
      key: "market_matching",
      title: "Piyasa Eşleştirme İzni",
      desc: "Meslek ve yetkinlik alanlarınızın canlı iş ilanı talepleriyle eşleştirilmesi.",
    },
  ];

  return (
    <AppShell
      title="Profil ve Ayarlar"
      subtitle="Hesap bilgileriniz, KVKK açık rıza yönetiminiz ve veri taşınabilirliği araçları."
    >
      {message && (
        <Alert variant="success" className="mb-5">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="danger" className="mb-5">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Profile Form */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserIcon className="h-4 w-4 text-brand" />
              Profil Bilgileri
            </CardTitle>
            <CardDescription>{user?.email || "—"}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveProfile} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="set-name">Ad Soyad</Label>
                <Input
                  id="set-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-prof">Meslek</Label>
                <Input
                  id="set-prof"
                  value={profession}
                  onChange={(e) => setProfession(e.target.value)}
                  placeholder="Örn: Yazılım Mühendisi"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-role">Hedef Pozisyon</Label>
                <Input
                  id="set-role"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  placeholder="Örn: Teknik Lider"
                />
              </div>
              <Button type="submit" disabled={saving}>
                <Save className="h-4 w-4" />
                {saving ? "Kaydediliyor..." : "Değişiklikleri Kaydet"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* KVKK Consent Toggles */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4 text-brand" />
                KVKK Rıza Yönetimi
              </CardTitle>
              <button
                type="button"
                onClick={() => setKvkkOpen(true)}
                className="text-xs font-bold text-brand hover:underline"
              >
                Aydınlatma Metni
              </button>
            </div>
            <CardDescription>
              6698 Sayılı KVKK kapsamında açık rıza tercihlerinizi istediğiniz an güncelleyin.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {consentItems.map((item) => {
              const rec = consents[item.key];
              const checked = Boolean(rec?.granted);
              return (
                <div
                  key={item.key}
                  className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 p-3.5 bg-slate-50/50"
                >
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-navy">{item.title}</p>
                    <p className="text-xs text-slate-500 leading-relaxed">{item.desc}</p>
                    <p className="text-[11px] font-medium text-slate-400">
                      {checked && rec?.granted_at
                        ? `Onaylandı: ${formatDateTR(rec.granted_at, true)}`
                        : rec?.revoked_at
                          ? `Geri çekildi: ${formatDateTR(rec.revoked_at, true)}`
                          : "Henüz kayıt yok"}
                    </p>
                  </div>
                  <Switch
                    checked={checked}
                    onCheckedChange={(val) => toggleConsent(item.key, val)}
                  />
                </div>
              );
            })}
          </CardContent>
        </Card>

        {/* Data Export & CV Shortcut */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="text-base">Veri Taşınabilirliği (KVKK Md. 11)</CardTitle>
            <CardDescription>
              Tüm profil, CV, analiz, piyasa araştırması ve denetim kayıtlarınızı JSON formatında
              indirin.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <a href="/api/settings?export=1">
              <Button variant="navy">
                <Download className="h-4 w-4 text-accent" />
                Verilerimi İndir (JSON)
              </Button>
            </a>
            <Link href="/cv-upload">
              <Button variant="outline">
                <FileUp className="h-4 w-4" />
                CV Sürümlerini Yönet / Sil
              </Button>
            </Link>
          </CardContent>
        </Card>

        {/* Danger Zone */}
        <Card className="lg:col-span-6 border-rose-200 bg-rose-50/40">
          <CardHeader>
            <CardTitle className="text-base text-rose-800 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" />
              Tehlikeli Bölge — Kalıcı Hesap Silme
            </CardTitle>
            <CardDescription className="text-rose-700/80">
              Bu işlem geri alınamaz. Hesabınız, tüm PDF CV&apos;leriniz, analizleriniz ve
              raporlarınız sunucudan kalıcı olarak silinir.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="danger" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="h-4 w-4" />
              Hesabımı ve Tüm Verilerimi Kalıcı Sil
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Delete Confirmation Modal */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent onClose={() => setDeleteOpen(false)} className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-rose-700">Kalıcı Hesap Silme Onayı</DialogTitle>
            <DialogDescription>
              Onaylamak için aşağıdaki kutuya <strong>SIL</strong> yazın. Tüm dosyalarınız ve
              kayıtlarınız geri döndürülemez biçimde silinecektir.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            placeholder="SIL"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>
              Vazgeç
            </Button>
            <Button
              variant="danger"
              disabled={deleteConfirmText.trim().toUpperCase() !== "SIL" || deleting}
              onClick={handleDeleteAccount}
            >
              {deleting ? "Siliniyor..." : "Evet, Kalıcı Olarak Sil"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <KvkkModal open={kvkkOpen} onOpenChange={setKvkkOpen} />
    </AppShell>
  );
}
