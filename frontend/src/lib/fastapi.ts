import type {
  CVAnalysisResult,
  CareerRoadmapResult,
  ExtractedCVProfile,
  MarketResearchResult,
  SkillComparisonResult,
} from "./types";

export class FastAPIError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = "FastAPIError";
    this.status = status;
  }
}

function getBaseUrl(): string {
  const raw = process.env.FASTAPI_URL || "http://127.0.0.1:8000";
  return raw.replace(/\/+$/, "");
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = 45000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new FastAPIError(
        "Analiz servisi zaman aşımına uğradı. Lütfen birkaç saniye sonra tekrar deneyin.",
        504
      );
    }
    throw new FastAPIError(
      "Arka plan FastAPI analiz servisine bağlanılamadı. Servisin http://127.0.0.1:8000 adresinde çalıştığından emin olun.",
      503
    );
  } finally {
    clearTimeout(timer);
  }
}

async function parseErrorDetail(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { detail?: string; error?: string; message?: string };
    return body.detail || body.error || body.message || `Analiz servisi hatası (${res.status}).`;
  } catch {
    return `Analiz servisi hatası (${res.status}).`;
  }
}

export interface FastAPIHealth {
  reachable: boolean;
  status: string;
  service?: string;
  version?: string;
  ocr_available?: boolean;
  llm_provider?: string | null;
  analysis_mode_default?: string;
  error?: string;
}

export async function checkHealth(): Promise<FastAPIHealth> {
  try {
    const res = await fetchWithTimeout(`${getBaseUrl()}/health`, { method: "GET" }, 5000);
    if (!res.ok) {
      return { reachable: false, status: "error", error: `HTTP ${res.status}` };
    }
    const data = (await res.json()) as Record<string, unknown>;
    return {
      reachable: true,
      status: String(data.status || "ok"),
      service: data.service ? String(data.service) : undefined,
      version: data.version ? String(data.version) : undefined,
      ocr_available: Boolean(data.ocr_available),
      llm_provider: data.llm_provider ? String(data.llm_provider) : null,
      analysis_mode_default: data.analysis_mode_default
        ? String(data.analysis_mode_default)
        : undefined,
    };
  } catch (err) {
    return {
      reachable: false,
      status: "offline",
      error: err instanceof Error ? err.message : "Bağlantı kurulamadı.",
    };
  }
}

export async function extractPdf(
  fileBuffer: Buffer,
  fileName: string
): Promise<ExtractedCVProfile> {
  const form = new FormData();
  const blob = new Blob([new Uint8Array(fileBuffer)], { type: "application/pdf" });
  form.append("file", blob, fileName);

  const res = await fetchWithTimeout(
    `${getBaseUrl()}/api/v1/extract-pdf`,
    { method: "POST", body: form },
    60000
  );
  if (!res.ok) {
    throw new FastAPIError(await parseErrorDetail(res), res.status);
  }
  return (await res.json()) as ExtractedCVProfile;
}

export async function analyzeCv(
  profile: ExtractedCVProfile,
  targetRole?: string | null,
  marketSkills: string[] = []
): Promise<CVAnalysisResult> {
  const res = await fetchWithTimeout(
    `${getBaseUrl()}/api/v1/analyze-cv`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        profile,
        target_role: targetRole || null,
        market_skills: marketSkills,
      }),
    },
    90000
  );
  if (!res.ok) {
    throw new FastAPIError(await parseErrorDetail(res), res.status);
  }
  return (await res.json()) as CVAnalysisResult;
}

export async function marketResearch(
  query: string,
  location = "Türkiye",
  skills: string[] = [],
  maxListings = 25
): Promise<MarketResearchResult> {
  const res = await fetchWithTimeout(
    `${getBaseUrl()}/api/v1/market-research`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query,
        location,
        skills,
        max_listings: maxListings,
      }),
    },
    60000
  );
  if (!res.ok) {
    throw new FastAPIError(await parseErrorDetail(res), res.status);
  }
  return (await res.json()) as MarketResearchResult;
}

export async function compareSkills(
  profile: ExtractedCVProfile,
  research: MarketResearchResult
): Promise<SkillComparisonResult> {
  const res = await fetchWithTimeout(
    `${getBaseUrl()}/api/v1/compare-skills`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        profile,
        market_research: research,
      }),
    },
    30000
  );
  if (!res.ok) {
    throw new FastAPIError(await parseErrorDetail(res), res.status);
  }
  return (await res.json()) as SkillComparisonResult;
}

export async function careerRoadmap(
  profile: ExtractedCVProfile,
  analysis: CVAnalysisResult,
  comparison: SkillComparisonResult | null,
  targetRole?: string | null
): Promise<CareerRoadmapResult> {
  const res = await fetchWithTimeout(
    `${getBaseUrl()}/api/v1/career-roadmap`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        profile,
        analysis,
        comparison,
        target_role: targetRole || null,
      }),
    },
    45000
  );
  if (!res.ok) {
    throw new FastAPIError(await parseErrorDetail(res), res.status);
  }
  return (await res.json()) as CareerRoadmapResult;
}

export interface ReportPayload {
  profile: ExtractedCVProfile;
  analysis: CVAnalysisResult;
  market_research?: MarketResearchResult | null;
  comparison?: SkillComparisonResult | null;
  roadmap?: CareerRoadmapResult | null;
  report_title?: string | null;
}

export async function generateReport(payload: ReportPayload): Promise<ArrayBuffer> {
  const res = await fetchWithTimeout(
    `${getBaseUrl()}/api/v1/generate-report`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    60000
  );
  if (!res.ok) {
    throw new FastAPIError(await parseErrorDetail(res), res.status);
  }
  return res.arrayBuffer();
}
