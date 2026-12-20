import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { readStoredFile } from "@/lib/storage";
import { sanitizeFileName } from "@/lib/utils";

type RouteCtx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, ctx: RouteCtx) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;
  const { id } = await ctx.params;

  const db = getDb();
  const row = db
    .prepare(`SELECT storage_path, file_name FROM cv_versions WHERE id = ? AND user_id = ?`)
    .get(id, auth.user.id);

  if (!row) {
    return NextResponse.json({ error: "CV dosyası bulunamadı." }, { status: 404 });
  }

  const fileBuf = readStoredFile(String(row.storage_path));
  if (!fileBuf) {
    return NextResponse.json(
      { error: "PDF dosyası depolama alanında bulunamadı." },
      { status: 404 }
    );
  }

  const safeName = sanitizeFileName(String(row.file_name || "cv.pdf"));
  const download = req.nextUrl.searchParams.get("download") === "1";

  return new NextResponse(new Uint8Array(fileBuf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safeName}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=300",
    },
  });
}
