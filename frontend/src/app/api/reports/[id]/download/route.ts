import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { logAudit } from "@/lib/kvkk";
import { readStoredFile } from "@/lib/storage";
import { sanitizeFileName } from "@/lib/utils";

type RouteCtx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, ctx: RouteCtx) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;
  const { id } = await ctx.params;

  const db = getDb();
  const row = db
    .prepare(`SELECT id, title, storage_path FROM pdf_reports WHERE id = ? AND user_id = ?`)
    .get(id, auth.user.id);

  if (!row) {
    return NextResponse.json({ error: "PDF raporu bulunamadı." }, { status: 404 });
  }

  const buffer = readStoredFile(String(row.storage_path));
  if (!buffer) {
    return NextResponse.json(
      { error: "Rapor dosyası depolama alanında bulunamadı." },
      { status: 404 }
    );
  }

  const inline = req.nextUrl.searchParams.get("inline") === "1";
  const safeName = sanitizeFileName(`${String(row.title)}.pdf`);

  if (!inline) {
    logAudit(auth.user.id, "PDF_REPORT_DOWNLOAD", "pdf_report", id);
  }

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${safeName}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=300",
    },
  });
}
