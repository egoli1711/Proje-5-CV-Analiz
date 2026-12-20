"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ShieldCheck,
  Lock,
  Mail,
  User as UserIcon,
  ArrowRight,
  Info,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import { BrandLogo } from "@/components/layout/brand-logo";
import { KvkkModal } from "@/components/layout/kvkk-modal";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

function AuthFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") === "register" ? "register" : "login";
  const nextPath = searchParams.get("next") || "/dashboard";

  const [tab, setTab] = useState(initialTab);
  const [kvkkOpen, setKvkkOpen] = useState(false);
  const [localSeedEnabled, setLocalSeedEnabled] = useState(false);

  // Login state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // Register state
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regDataConsent, setRegDataConsent] = useState(false);
  const [regAiConsent, setRegAiConsent] = useState(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { user: unknown; local_seed_enabled?: boolean }) => {
        if (d.local_seed_enabled) setLocalSeedEnabled(true);
        if (d.user) router.replace(nextPath);
      })
      .catch(() => {});
  }, [router, nextPath]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Giriş yapılamadı.");
        return;
      }
      router.replace(nextPath);
    } catch {
      setError("Sunucuyla iletişim kurulamadı. Lütfen tekrar deneyin.");
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!regDataConsent) {
      setError("Kayıt olmak için KVKK veri işleme aydınlatma metnini onaylamalısınız.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: regName,
          email: regEmail,
          password: regPassword,
          data_processing_consent: regDataConsent,
          ai_transfer_consent: regAiConsent,
          market_matching_consent: true,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Kayıt tamamlanamadı.");
        return;
      }
      router.replace("/dashboard");
    } catch {
      setError("Sunucuyla iletişim kurulamadı. Lütfen tekrar deneyin.");
    } finally {
      setLoading(false);
    }
  }

  function fillTestAccount(email: string, password: string) {
    setTab("login");
    setLoginEmail(email);
    setLoginPassword(password);
    setError(null);
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-surface-canvas">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-navy text-white p-10 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_right,_rgba(30,111,255,0.4),_transparent_60%)]" />
        <div className="relative">
          <Link href="/">
            <BrandLogo light />
          </Link>
        </div>

        <div className="relative space-y-6 my-auto">
          <Badge className="bg-accent/20 text-accent border-accent/30">
            <Sparkles className="h-3.5 w-3.5" />
            Güvenli SaaS Kariyer Analiz Platformu
          </Badge>
          <h1 className="font-display text-3xl font-extrabold leading-tight">
            Özgeçmişinizi <span className="text-accent">profesyonel bakış açısıyla</span> yeniden
            keşfedin.
          </h1>
          <ul className="space-y-3 text-sm text-navy-100">
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="h-5 w-5 text-accent shrink-0 mt-0.5" />
              <span>6698 sayılı KVKK uyumlu açık rıza ve veri silme kontrolü</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Lock className="h-5 w-5 text-accent shrink-0 mt-0.5" />
              <span>Yüklenen PDF dosyaları yalnızca size özel gizli depolamada saklanır</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Sparkles className="h-5 w-5 text-accent shrink-0 mt-0.5" />
              <span>Kanıta dayalı analiz, piyasa eşleştirmesi ve 16 bölümlük PDF rapor</span>
            </li>
          </ul>
        </div>

        <p className="relative text-xs text-navy-200">
          © {new Date().getFullYear()} CV INTELLIGENCE • Türkiye İş Piyasası Odaklı Kariyer Analizi
        </p>
      </div>

      {/* Right Auth Form */}
      <div className="lg:col-span-7 flex flex-col items-center justify-center p-4 sm:p-8 lg:p-12">
        <div className="w-full max-w-md space-y-5">
          <div className="lg:hidden flex justify-center mb-2">
            <Link href="/">
              <BrandLogo />
            </Link>
          </div>

          <div className="text-center lg:text-left">
            <h2 className="font-display text-2xl font-extrabold text-navy">
              {tab === "login" ? "Hesabınıza Giriş Yapın" : "Yeni Hesap Oluşturun"}
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              {tab === "login"
                ? "CV analizlerinize ve raporlarınıza güvenle erişin."
                : "Birkaç saniyede kaydolun ve ilk PDF CV'nizi yükleyin."}
            </p>
          </div>

          <Card className="border-slate-200/90 shadow-card-hover">
            <CardContent className="p-6">
              {error && (
                <Alert variant="danger" className="mb-4">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <Tabs value={tab} onValueChange={(v) => { setTab(v); setError(null); }}>
                <TabsList className="grid grid-cols-2 w-full mb-5">
                  <TabsTrigger value="login">Giriş Yap</TabsTrigger>
                  <TabsTrigger value="register">Kayıt Ol</TabsTrigger>
                </TabsList>

                <TabsContent value="login" className="mt-0">
                  <form onSubmit={handleLogin} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="login-email">E-posta Adresi</Label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <Input
                          id="login-email"
                          type="email"
                          required
                          autoComplete="email"
                          placeholder="ornek@alanadi.com"
                          className="pl-9"
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="login-password">Şifre</Label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <Input
                          id="login-password"
                          type="password"
                          required
                          autoComplete="current-password"
                          placeholder="••••••••"
                          className="pl-9"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                        />
                      </div>
                    </div>

                    <Button type="submit" disabled={loading} className="w-full" size="lg">
                      {loading ? "Giriş yapılıyor..." : "Giriş Yap"}
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </form>
                </TabsContent>

                <TabsContent value="register" className="mt-0">
                  <form onSubmit={handleRegister} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-name">Ad Soyad</Label>
                      <div className="relative">
                        <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <Input
                          id="reg-name"
                          type="text"
                          required
                          placeholder="Adınız Soyadınız"
                          className="pl-9"
                          value={regName}
                          onChange={(e) => setRegName(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="reg-email">E-posta Adresi</Label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <Input
                          id="reg-email"
                          type="email"
                          required
                          autoComplete="email"
                          placeholder="ornek@alanadi.com"
                          className="pl-9"
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="reg-password">Şifre (En az 8 karakter)</Label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <Input
                          id="reg-password"
                          type="password"
                          required
                          minLength={8}
                          autoComplete="new-password"
                          placeholder="En az 8 karakterli güçlü şifre"
                          className="pl-9"
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="space-y-2.5 rounded-xl bg-slate-50 p-3.5 border border-slate-200/70">
                      <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={regDataConsent}
                          onChange={(e) => setRegDataConsent(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
                        />
                        <span>
                          <button
                            type="button"
                            onClick={() => setKvkkOpen(true)}
                            className="font-bold text-brand underline underline-offset-2"
                          >
                            KVKK Aydınlatma Metni
                          </button>
                          &apos;ni okudum ve kişisel verilerimin analiz amacıyla işlenmesini kabul
                          ediyorum. <strong className="text-rose-600">(Zorunlu)</strong>
                        </span>
                      </label>

                      <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={regAiConsent}
                          onChange={(e) => setRegAiConsent(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
                        />
                        <span>
                          Yapay zekâ (LLM) destekli analiz için açık rıza veriyorum.{" "}
                          <span className="text-slate-500">
                            (İsteğe bağlı; Ayarlar&apos;dan değiştirilebilir.)
                          </span>
                        </span>
                      </label>
                    </div>

                    <Button type="submit" disabled={loading} variant="navy" className="w-full" size="lg">
                      {loading ? "Hesap oluşturuluyor..." : "Hesap Oluştur"}
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </form>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          {/* Clearly labeled local test account box (only shown in local seed mode) */}
          {localSeedEnabled && (
            <Alert variant="warning">
              <Info className="h-4 w-4 shrink-0 mt-0.5 text-accent-text" />
              <div className="space-y-2 w-full">
                <AlertTitle className="text-xs font-extrabold uppercase tracking-wide">
                  Yerel Test Hesapları (Sadece Yerel Mod)
                </AlertTitle>
                <AlertDescription className="text-xs">
                  Aşağıdaki hesaplar yalnızca yerel geliştirme testi içindir; sahte CV veya analiz
                  verisi içermez.
                </AlertDescription>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => fillTestAccount("demo@cvintelligence.local", "Demo1234!")}
                    className="rounded-lg bg-white border border-amber-300 px-2.5 py-1.5 text-xs font-semibold text-navy hover:bg-amber-50 transition-colors"
                  >
                    Kullanıcı: demo@cvintelligence.local
                  </button>
                  <button
                    type="button"
                    onClick={() => fillTestAccount("admin@cvintelligence.local", "Admin1234!")}
                    className="rounded-lg bg-white border border-amber-300 px-2.5 py-1.5 text-xs font-semibold text-navy hover:bg-amber-50 transition-colors"
                  >
                    Yönetici: admin@cvintelligence.local
                  </button>
                </div>
              </div>
            </Alert>
          )}

          <p className="text-center text-xs text-slate-500">
            <Link href="/" className="hover:text-brand font-medium">
              ← Ana sayfaya dön
            </Link>
          </p>
        </div>
      </div>

      <KvkkModal open={kvkkOpen} onOpenChange={setKvkkOpen} />
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-surface-canvas text-sm text-slate-500">
          Yükleniyor...
        </div>
      }
    >
      <AuthFormInner />
    </Suspense>
  );
}
