"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  Search,
  Globe,
  ExternalLink,
  AlertTriangle,
  CheckCircle2,
  Info,
  Sparkles,
  Building2,
  MapPin,
  Clock,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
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
import type { CVVersionSummary, OfficialBoardLink, StoredMarketResearch } from "@/lib/types";

const COLORS = ["#1E6FFF", "#0B1F3A", "#FFC93C", "#0EA5E9"];

const DEFAULT_OFFICIAL_BOARDS: OfficialBoardLink[] = [
  { name: "LinkedIn Jobs", url: "https://www.linkedin.com/jobs/", region: "Global / TR", note: "Profesyonel ağ ve kurumsal ilanlar" },
  { name: "Indeed", url: "https://tr.indeed.com/", region: "Global / TR", note: "Geniş kapsamlı iş ilanı araması" },
  { name: "Glassdoor", url: "https://www.glassdoor.com/Job/", region: "Global", note: "Şirket değerlendirmeleri ve ilanlar" },
  { name: "Kariyer.net", url: "https://www.kariyer.net/is-ilanlari", region: "Türkiye", note: "Türkiye'nin önde gelen kariyer platformu" },
  { name: "Eleman.net", url: "https://www.eleman.net/is-ilanlari", region: "Türkiye", note: "Türkiye geneli güncel ilanlar" },
  { name: "İşin Olsun", url: "https://isinolsun.com/is-ilanlari", region: "Türkiye", note: "Hızlı başvuru ve sektörel ilanlar" },
  { name: "İŞKUR", url: "https://esube.iskur.gov.tr/Istihdam/AcikIsIlanAra.aspx", region: "Türkiye (Resmi)", note: "Türkiye İş Kurumu açık iş ilanları" },
  { name: "TÜİK", url: "https://data.tuik.gov.tr/", region: "Türkiye (Resmi)", note: "Resmi işgücü ve istihdam istatistikleri" },
];

export default function MarketResearchPage() {
  const [versions, setVersions] = useState<CVVersionSummary[]>([]);
  const [selectedVersionId, setSelectedVersionId] = useState("");
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState("Türkiye");
  const [runs, setRuns] = useState<StoredMarketResearch[]>([]);
  const [active, setActive] = useState<StoredMarketResearch | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // filters
  const [workModeFilter, setWorkModeFilter] = useState("ALL");
  const [listingSearch, setListingSearch] = useState("");

  const loadData = useCallback(async () => {
    const [cvRes, mrRes] = await Promise.all([
      fetch("/api/cvs", { cache: "no-store" }),
      fetch("/api/market-research", { cache: "no-store" }),
    ]);
    if (cvRes.ok) {
      const cvData = (await cvRes.json()) as { versions: CVVersionSummary[] };
      setVersions(cvData.versions || []);
      if (cvData.versions?.length) {
        setSelectedVersionId(cvData.versions[0].id);
        if (!query && cvData.versions[0].profile_summary?.profession) {
          setQuery(cvData.versions[0].profile_summary.profession);
        }
      }
    }
    if (mrRes.ok) {
      const mrData = (await mrRes.json()) as { runs: StoredMarketResearch[] };
      setRuns(mrData.runs || []);
      if (mrData.runs?.length) setActive(mrData.runs[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function fillFromCv() {
    const v = versions.find((item) => item.id === selectedVersionId);
    if (v?.profile_summary?.profession) {
      setQuery(v.profile_summary.profession);
    } else if (v?.profile_summary?.specialization) {
      setQuery(v.profile_summary.specialization);
    }
  }

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) {
      setError("Lütfen aramak istediğiniz meslek veya pozisyon adını girin.");
      return;
    }
    setError(null);
    setRunning(true);
    try {
      const res = await fetch("/api/market-research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: query.trim(),
          location: location.trim() || "Türkiye",
          version_id: selectedVersionId || null,
          max_listings: 25,
        }),
      });
      const data = (await res.json()) as { error?: string; run?: StoredMarketResearch };
      if (!res.ok || !data.run) {
        setError(data.error || "Piyasa araştırması başarısız oldu.");
        return;
      }
      setActive(data.run);
      setRuns((prev) => [data.run!, ...prev]);
    } catch {
      setError("Araştırma servisiyle iletişim kurulamadı.");
    } finally {
      setRunning(false);
    }
  }

  const r = active?.result;

  const filteredListings = useMemo(() => {
    const list = r?.listings || [];
    return list.filter((item) => {
      if (workModeFilter !== "ALL" && item.work_mode !== workModeFilter) return false;
      if (listingSearch.trim()) {
        const q = listingSearch.toLowerCase();
        const match =
          item.title.toLowerCase().includes(q) ||
          item.company.toLowerCase().includes(q) ||
          item.city.toLowerCase().includes(q) ||
          item.required_skills.some((s) => s.toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [r?.listings, workModeFilter, listingSearch]);

  const boards = r?.official_board_links?.length
    ? r.official_board_links
    : DEFAULT_OFFICIAL_BOARDS;

  return (
    <AppShell
      title="Piyasa Araştırması"
      subtitle="İzinli iş ilanı kaynakları üzerinden gerçek talep analizi ve resmi portal bağlantıları."
    >
      {/* Search Card */}
      <Card className="mb-6">
        <CardContent className="p-5">
          <form onSubmit={handleSearch} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-5 space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="mr-query">Meslek / Pozisyon</Label>
                {versions.length > 0 && (
                  <button
                    type="button"
                    onClick={fillFromCv}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-brand hover:underline"
                  >
                    <Sparkles className="h-3 w-3" />
                    CV&apos;den Doldur
                  </button>
                )}
              </div>
              <Input
                id="mr-query"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Örn: Veri Analisti, Python Geliştirici"
              />
            </div>
            <div className="md:col-span-3 space-y-1.5">
              <Label htmlFor="mr-loc">Şehir / Ülke</Label>
              <Input
                id="mr-loc"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Örn: İstanbul, Türkiye"
              />
            </div>
            <div className="md:col-span-2 space-y-1.5">
              <Label htmlFor="mr-cv">Bağlı CV</Label>
              <Select
                id="mr-cv"
                value={selectedVersionId}
                onChange={(e) => setSelectedVersionId(e.target.value)}
              >
                <option value="">Seçilmedi</option>
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.version_number} ({v.file_name})
                  </option>
                ))}
              </Select>
            </div>
            <div className="md:col-span-2">
              <Button type="submit" disabled={running} className="w-full">
                <Search className="h-4 w-4" />
                {running ? "Araştırılıyor..." : "Araştır"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {error && (
        <Alert variant="danger" className="mb-6">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Sufficiency Banner & Sources */}
      {active && r && (
        <div className="space-y-6 mb-8">
          <Alert
            variant={
              r.data_sufficiency === "sufficient"
                ? "success"
                : r.data_sufficiency === "limited"
                  ? "warning"
                  : "info"
            }
          >
            {r.data_sufficiency === "sufficient" ? (
              <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
            ) : r.data_sufficiency === "limited" ? (
              <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
            ) : (
              <Info className="h-5 w-5 shrink-0 mt-0.5" />
            )}
            <div className="w-full space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <AlertTitle>
                  Veri Yeterlilik Durumu:{" "}
                  {r.data_sufficiency === "sufficient"
                    ? "Yeterli Veri"
                    : r.data_sufficiency === "limited"
                      ? "Sınırlı Veri"
                      : "Canlı Veri Bulunamadı"}
                </AlertTitle>
                <span className="text-xs opacity-75">
                  Sorgu: <strong>{active.query}</strong> ({active.location}) •{" "}
                  {formatDateTR(active.fetched_at, true)}
                </span>
              </div>
              <AlertDescription>{r.sufficiency_note}</AlertDescription>

              {r.sources_queried?.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {r.sources_queried.map((src) => (
                    <Badge
                      key={src.name}
                      variant={
                        src.status === "ok"
                          ? "success"
                          : src.status === "error"
                            ? "danger"
                            : "outline"
                      }
                      title={src.note}
                    >
                      {src.name}:{" "}
                      {src.status === "ok"
                        ? `${src.count} ilan`
                        : src.status === "empty"
                          ? "Sonuç yok"
                          : src.status === "skipped"
                            ? "Anahtar tanımlı değil"
                            : "Hata"}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          </Alert>

          {/* Charts */}
          {(r.top_demanded_skills?.length > 0 || r.work_mode_distribution?.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <Card className="lg:col-span-7">
                <CardHeader>
                  <CardTitle className="text-base">En Çok Talep Edilen Beceriler (%)</CardTitle>
                  <CardDescription>Gerçek ilanlardan çıkarılan beceri sıklığı</CardDescription>
                </CardHeader>
                <CardContent>
                  {r.top_demanded_skills?.length ? (
                    <div className="h-[260px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={r.top_demanded_skills.slice(0, 10)}
                          layout="vertical"
                          margin={{ top: 4, right: 20, left: 20, bottom: 4 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                          <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} />
                          <YAxis type="category" dataKey="skill" width={105} tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Bar dataKey="frequency_pct" name="Talep (%)" fill="#1E6FFF" radius={[0, 6, 6, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <p className="text-sm text-slate-500">Yeterli beceri verisi yok.</p>
                  )}
                </CardContent>
              </Card>

              <Card className="lg:col-span-5">
                <CardHeader>
                  <CardTitle className="text-base">Çalışma Modeli Dağılımı</CardTitle>
                  <CardDescription>Uzaktan, hibrit ve ofis oranları</CardDescription>
                </CardHeader>
                <CardContent>
                  {r.work_mode_distribution?.length ? (
                    <div className="h-[260px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={r.work_mode_distribution}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={52}
                            outerRadius={88}
                            paddingAngle={3}
                            label={({ name, value }) => `${name}: ${value}`}
                          >
                            {r.work_mode_distribution.map((entry, idx) => (
                              <Cell key={entry.name + idx} fill={COLORS[idx % COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <p className="text-sm text-slate-500">Çalışma modeli verisi bulunamadı.</p>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {/* Filterable Real Job Listings */}
          <Card>
            <CardHeader>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">
                    Gerçek İş İlanları ({filteredListings.length})
                  </CardTitle>
                  <CardDescription>
                    Tüm bağlantılar doğrudan orijinal ilan kaynağına yönlendirir.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Input
                    value={listingSearch}
                    onChange={(e) => setListingSearch(e.target.value)}
                    placeholder="İlan, şirket veya beceri filtrele..."
                    className="h-9 w-52 text-xs"
                  />
                  <Select
                    value={workModeFilter}
                    onChange={(e) => setWorkModeFilter(e.target.value)}
                    className="h-9 w-36 text-xs"
                  >
                    <option value="ALL">Tüm Modeller</option>
                    <option value="Uzaktan">Uzaktan</option>
                    <option value="Hibrit">Hibrit</option>
                    <option value="Ofis">Ofis</option>
                  </Select>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Pozisyon & Şirket</TableHead>
                    <TableHead>Konum / Model</TableHead>
                    <TableHead>Aranan Beceriler</TableHead>
                    <TableHead>Güncellik</TableHead>
                    <TableHead>Kaynak</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredListings.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-slate-500 py-8 text-xs">
                        {r.listings?.length
                          ? "Filtre kriterlerinize uyan ilan bulunamadı."
                          : "Bu arama için canlı API üzerinden ilan dönmedi. Aşağıdaki resmi iş ilanı portallarını doğrudan kullanabilirsiniz."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredListings.map((job) => (
                      <TableRow key={job.id}>
                        <TableCell>
                          <p className="font-bold text-navy text-sm">{job.title}</p>
                          <p className="text-xs text-slate-500 inline-flex items-center gap-1 mt-0.5">
                            <Building2 className="h-3 w-3" />
                            {job.company}
                          </p>
                        </TableCell>
                        <TableCell className="text-xs">
                          <p className="inline-flex items-center gap-1 text-slate-600">
                            <MapPin className="h-3 w-3" />
                            {job.city}
                          </p>
                          <div className="mt-1">
                            <Badge variant="outline" className="text-[10px]">
                              {job.work_mode}
                            </Badge>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1 max-w-xs">
                            {job.required_skills?.slice(0, 5).map((sk) => (
                              <Badge key={sk} variant="default" className="text-[10px]">
                                {sk}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs">
                          <Badge variant={job.is_recent ? "success" : "outline"}>
                            <Clock className="h-3 w-3" />
                            {job.is_recent ? "Güncel" : "Eski / Belirsiz"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <a
                            href={job.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline"
                          >
                            {job.source}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {runs.length > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">Geçmiş Aramalar:</span>
              {runs.map((run) => (
                <button
                  key={run.id}
                  type="button"
                  onClick={() => setActive(run)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    active.id === run.id
                      ? "border-brand bg-brand-light text-brand"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {run.query} ({run.location})
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Compliant Official Job Boards */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Globe className="h-5 w-5 text-brand" />
            Resmi ve Güvenilir İş İlanı Platformları
          </CardTitle>
          <CardDescription>
            İzinsiz veri kazıma (scraping) yapılmaz. Aşağıdaki Türkiye ve global kaynaklarda
            doğrudan arama yapabilirsiniz.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {boards.map((board) => (
              <a
                key={board.name}
                href={board.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group rounded-xl border border-slate-200 bg-surface-canvas/60 p-4 hover:border-brand hover:bg-white hover:shadow-card transition-all"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-display text-sm font-bold text-navy group-hover:text-brand transition-colors">
                    {board.name}
                  </p>
                  <ExternalLink className="h-3.5 w-3.5 text-slate-400 group-hover:text-brand shrink-0 mt-0.5" />
                </div>
                <Badge variant="outline" className="mt-2 text-[10px]">
                  {board.region}
                </Badge>
                {board.note && (
                  <p className="text-[11px] text-slate-500 mt-2 leading-snug">{board.note}</p>
                )}
              </a>
            ))}
          </div>
        </CardContent>
      </Card>
    </AppShell>
  );
}
