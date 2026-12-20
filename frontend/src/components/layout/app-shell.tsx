"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  FileUp,
  Sparkles,
  TrendingUp,
  GitCompareArrows,
  Route,
  FileText,
  History,
  Settings,
  ShieldAlert,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  Database,
  ChevronLeft,
  ChevronRight,
  FileBadge2,
} from "lucide-react";
import { BrandLogo } from "./brand-logo";
import { KvkkModal } from "./kvkk-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn, getInitials } from "@/lib/utils";
import type { AuthUser, CVVersionSummary, DataMode } from "@/lib/types";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "CV Yükleme", href: "/cv-upload", icon: FileUp },
  { label: "CV Analizi", href: "/analysis", icon: Sparkles },
  { label: "Piyasa Araştırması", href: "/market-research", icon: TrendingUp },
  { label: "Beceri Karşılaştırması", href: "/skill-comparison", icon: GitCompareArrows },
  { label: "Kariyer Yol Haritası", href: "/career-roadmap", icon: Route },
  { label: "PDF Rapor Merkezi", href: "/reports", icon: FileText },
  { label: "Analiz Geçmişi", href: "/history", icon: History },
  { label: "Profil ve Ayarlar", href: "/settings", icon: Settings },
  { label: "Yönetici Paneli", href: "/admin", icon: ShieldAlert, adminOnly: true },
];

export interface AppShellProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  activeCv?: CVVersionSummary | null;
  actions?: React.ReactNode;
  onUserLoaded?: (user: AuthUser, dataMode: DataMode) => void;
}

export function AppShell({
  title,
  subtitle,
  children,
  activeCv,
  actions,
  onUserLoaded,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [dataMode, setDataMode] = useState<DataMode>("local");
  const [authChecked, setAuthChecked] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [kvkkOpen, setKvkkOpen] = useState(false);
  const [latestCv, setLatestCv] = useState<CVVersionSummary | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        const data = (await res.json()) as {
          user: AuthUser | null;
          data_mode: DataMode;
        };
        if (!active) return;
        if (!data.user) {
          router.replace(`/auth?next=${encodeURIComponent(pathname || "/dashboard")}`);
          return;
        }
        setUser(data.user);
        setDataMode(data.data_mode || "local");
        onUserLoaded?.(data.user, data.data_mode || "local");

        // fetch latest CV version pill if not provided
        if (activeCv === undefined) {
          const cvRes = await fetch("/api/cvs", { cache: "no-store" });
          if (cvRes.ok) {
            const cvData = (await cvRes.json()) as { versions: CVVersionSummary[] };
            if (active && cvData.versions?.length) {
              setLatestCv(cvData.versions[0]);
            }
          }
        }
      } catch {
        // stay silent; page fetches will show errors
      } finally {
        if (active) setAuthChecked(true);
      }
    }
    load();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const displayCv = activeCv !== undefined ? activeCv : latestCv;

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/auth");
  }

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || user?.role === "admin");

  const sidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-navy text-white">
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between px-4 border-b border-white/10 shrink-0">
        <Link href="/dashboard" className="min-w-0" onClick={() => setMobileOpen(false)}>
          <BrandLogo light compact={!isMobile && sidebarCollapsed} />
        </Link>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-navy-200 hover:bg-white/10 hover:text-white"
            aria-label="Menüyü kapat"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setSidebarCollapsed((s) => !s)}
            className="hidden lg:flex rounded-lg p-1.5 text-navy-200 hover:bg-white/10 hover:text-white transition-colors"
            aria-label={sidebarCollapsed ? "Menüyü genişlet" : "Menüyü daralt"}
          >
            {sidebarCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1 scrollbar-thin">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              title={!isMobile && sidebarCollapsed ? item.label : undefined}
              className={cn(
                "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150",
                active
                  ? "bg-brand text-white shadow-sm"
                  : "text-navy-100/85 hover:bg-white/10 hover:text-white"
              )}
            >
              <Icon
                className={cn(
                  "h-[18px] w-[18px] shrink-0",
                  active ? "text-accent" : "text-navy-200 group-hover:text-white"
                )}
              />
              {(!sidebarCollapsed || isMobile) && <span className="truncate">{item.label}</span>}
              {(!sidebarCollapsed || isMobile) && item.adminOnly && (
                <span className="ml-auto rounded-md bg-accent/20 px-1.5 py-0.5 text-[10px] font-bold text-accent">
                  Admin
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Bottom KVKK & User */}
      <div className="border-t border-white/10 p-3 space-y-2 shrink-0">
        <button
          type="button"
          onClick={() => setKvkkOpen(true)}
          className={cn(
            "flex w-full items-center gap-2.5 rounded-xl bg-white/5 px-3 py-2 text-xs font-medium text-navy-100 hover:bg-white/10 transition-colors",
            !isMobile && sidebarCollapsed && "justify-center px-0"
          )}
        >
          <ShieldCheck className="h-4 w-4 shrink-0 text-accent" />
          {(!sidebarCollapsed || isMobile) && (
            <span className="truncate">KVKK Aydınlatma Metni</span>
          )}
        </button>

        {user && (
          <div
            className={cn(
              "flex items-center gap-2.5 rounded-xl bg-navy-900/60 p-2.5",
              !isMobile && sidebarCollapsed && "justify-center"
            )}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-xs font-extrabold text-navy">
              {getInitials(user.full_name)}
            </div>
            {(!sidebarCollapsed || isMobile) && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-white">{user.full_name}</p>
                <p className="truncate text-[11px] text-navy-200">{user.email}</p>
              </div>
            )}
            {(!sidebarCollapsed || isMobile) && (
              <button
                type="button"
                onClick={handleLogout}
                title="Çıkış Yap"
                className="rounded-lg p-1.5 text-navy-200 hover:bg-white/10 hover:text-accent transition-colors"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );

  if (!authChecked && !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-canvas">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 rounded-full border-4 border-brand/20 border-t-brand animate-spin" />
          <p className="text-sm font-medium text-slate-500">Oturum doğrulanıyor...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-surface-canvas">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 z-30 transition-all duration-200 shadow-navy",
          sidebarCollapsed ? "lg:w-[76px]" : "lg:w-[260px]"
        )}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-navy-900/60 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-[270px] max-w-[85vw] h-full shadow-navy">
            {sidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div
        className={cn(
          "flex-1 flex flex-col min-w-0 transition-all duration-200",
          sidebarCollapsed ? "lg:pl-[76px]" : "lg:pl-[260px]"
        )}
      >
        {/* Topbar */}
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-xl p-2 text-navy hover:bg-slate-100"
              aria-label="Menüyü aç"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-extrabold text-navy truncate">
                {title}
              </h1>
              {subtitle && (
                <p className="hidden sm:block text-xs text-slate-500 truncate">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {displayCv ? (
              <Link
                href="/cv-upload"
                className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-navy hover:border-brand hover:bg-brand-light transition-colors max-w-[230px]"
                title={displayCv.file_name}
              >
                <FileBadge2 className="h-3.5 w-3.5 shrink-0 text-brand" />
                <span className="truncate">{displayCv.file_name}</span>
                <span className="shrink-0 rounded bg-navy px-1.5 py-0.2 text-[10px] font-bold text-accent">
                  v{displayCv.version_number}
                </span>
              </Link>
            ) : (
              <Link href="/cv-upload" className="hidden md:inline-flex">
                <Badge variant="warning">CV Yüklenmedi</Badge>
              </Link>
            )}

            <Badge
              variant={dataMode === "supabase" ? "success" : "info"}
              className="hidden sm:inline-flex"
            >
              <Database className="h-3 w-3" />
              {dataMode === "supabase" ? "Supabase" : "Yerel Mod"}
            </Badge>

            <button
              type="button"
              onClick={() => setKvkkOpen(true)}
              className="hidden xl:inline-flex items-center gap-1 rounded-full border border-amber-300 bg-accent-light px-2.5 py-1 text-xs font-bold text-accent-text hover:bg-accent/40 transition-colors"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              KVKK
            </button>

            {actions}

            <Button
              variant="ghost"
              size="icon"
              onClick={handleLogout}
              className="sm:hidden"
              title="Çıkış Yap"
            >
              <LogOut className="h-4 w-4 text-slate-600" />
            </Button>
          </div>
        </header>

        {/* Page body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto animate-fade-in">
          {children}
        </main>
      </div>

      <KvkkModal open={kvkkOpen} onOpenChange={setKvkkOpen} />
    </div>
  );
}
