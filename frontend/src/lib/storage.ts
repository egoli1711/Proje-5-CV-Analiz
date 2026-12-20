import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { sanitizeFileName } from "./utils";

const DATA_ROOT = process.env.DATA_DIR?.trim()
  ? path.resolve(process.env.DATA_DIR.trim())
  : process.env.VERCEL === "1"
    ? path.join(os.tmpdir(), "cv_intelligence_data")
    : path.resolve(process.cwd(), "data");
const UPLOADS_ROOT = path.join(DATA_ROOT, "uploads");
const REPORTS_ROOT = path.join(DATA_ROOT, "reports");

export function getDataRoot(): string {
  if (!fs.existsSync(DATA_ROOT)) {
    fs.mkdirSync(DATA_ROOT, { recursive: true });
  }
  return DATA_ROOT;
}

export function ensurePrivateDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

/**
 * Ensures any resolved path stays strictly inside the allowed private root directory
 * to prevent path traversal attacks.
 */
function assertSafeChildPath(root: string, candidate: string): string {
  const resolvedRoot = path.resolve(root);
  const resolvedCandidate = path.resolve(candidate);
  if (
    resolvedCandidate !== resolvedRoot &&
    !resolvedCandidate.startsWith(resolvedRoot + path.sep)
  ) {
    throw new Error("Geçersiz dosya yolu tespit edildi.");
  }
  return resolvedCandidate;
}

export function saveUserUpload(
  userId: string,
  originalName: string,
  buffer: Buffer
): { storagePath: string; sha256: string; safeName: string } {
  const userDir = assertSafeChildPath(UPLOADS_ROOT, path.join(UPLOADS_ROOT, sanitizeFileName(userId)));
  ensurePrivateDir(userDir);
  const safeName = sanitizeFileName(originalName.endsWith(".pdf") ? originalName : `${originalName}.pdf`);
  const uniqueName = `${Date.now()}_${crypto.randomUUID().slice(0, 8)}_${safeName}`;
  const absolutePath = assertSafeChildPath(userDir, path.join(userDir, uniqueName));
  fs.writeFileSync(absolutePath, buffer);
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
  const relativePath = path.relative(DATA_ROOT, absolutePath).replace(/\\/g, "/");
  return { storagePath: relativePath, sha256, safeName };
}

export function saveUserReport(
  userId: string,
  fileName: string,
  buffer: Buffer
): { storagePath: string; sizeBytes: number } {
  const userDir = assertSafeChildPath(REPORTS_ROOT, path.join(REPORTS_ROOT, sanitizeFileName(userId)));
  ensurePrivateDir(userDir);
  const safeName = sanitizeFileName(fileName.endsWith(".pdf") ? fileName : `${fileName}.pdf`);
  const uniqueName = `${Date.now()}_${crypto.randomUUID().slice(0, 8)}_${safeName}`;
  const absolutePath = assertSafeChildPath(userDir, path.join(userDir, uniqueName));
  fs.writeFileSync(absolutePath, buffer);
  const relativePath = path.relative(DATA_ROOT, absolutePath).replace(/\\/g, "/");
  return { storagePath: relativePath, sizeBytes: buffer.byteLength };
}

export function readStoredFile(storagePath: string): Buffer | null {
  try {
    const abs = assertSafeChildPath(DATA_ROOT, path.join(DATA_ROOT, storagePath));
    if (!fs.existsSync(abs)) return null;
    return fs.readFileSync(abs);
  } catch {
    return null;
  }
}

export function deleteStoredFile(storagePath: string): void {
  try {
    const abs = assertSafeChildPath(DATA_ROOT, path.join(DATA_ROOT, storagePath));
    if (fs.existsSync(abs)) {
      fs.unlinkSync(abs);
    }
  } catch {
    // ignore missing files on cleanup
  }
}

export function deleteUserStorageDirs(userId: string): void {
  const safeUid = sanitizeFileName(userId);
  for (const root of [UPLOADS_ROOT, REPORTS_ROOT]) {
    try {
      const target = assertSafeChildPath(root, path.join(root, safeUid));
      if (fs.existsSync(target)) {
        fs.rmSync(target, { recursive: true, force: true });
      }
    } catch {
      // ignore
    }
  }
}

export function estimatePdfPageCount(buffer: Buffer): number {
  try {
    const text = buffer.toString("latin1");
    const matches = text.match(/\/Type\s*\/Page\b/g);
    return matches && matches.length > 0 ? matches.length : 1;
  } catch {
    return 1;
  }
}
