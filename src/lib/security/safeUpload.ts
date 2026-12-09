import path from "path";
import { promises as fs } from "fs";
import { ALLOWED_UPLOAD_EXTENSIONS } from "@/lib/security/maliciousPathGuard";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const EXT_FROM_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/gif": ".gif",
  "image/webp": ".webp",
};

const EXT_FROM_SIGNATURE: Record<string, string> = {
  jpeg: ".jpg",
  png: ".png",
  gif: ".gif",
  webp: ".webp",
};

export function sanitizeUploadOriginalName(originalName: string): string {
  const base = path.basename(originalName.replace(/\\/g, "/"));
  return base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100);
}

/**
 * Detect image type from magic bytes (file signature), not client MIME/extension.
 */
export function detectImageSignature(
  buffer: Buffer
): "jpeg" | "png" | "gif" | "webp" | null {
  if (!buffer || buffer.length < 3) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpeg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "png";
  }
  // GIF: GIF87a / GIF89a
  if (
    buffer.length >= 6 &&
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38 &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return "gif";
  }
  // WEBP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return "webp";
  }

  return null;
}

export function resolveSafeUploadExtension(
  originalName: string,
  mimeType?: string | null
): string | null {
  const sanitized = sanitizeUploadOriginalName(originalName || "upload");
  const dot = sanitized.lastIndexOf(".");
  let ext = dot > 0 ? sanitized.slice(dot).toLowerCase() : "";

  if ((!ext || !ALLOWED_UPLOAD_EXTENSIONS.has(ext)) && mimeType) {
    const fromMime = EXT_FROM_MIME[mimeType.toLowerCase()];
    if (fromMime) ext = fromMime;
  }

  if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext)) return null;
  // Disallow SVG in untrusted user uploads (XSS risk when served)
  if (ext === ".svg") return null;
  return ext;
}

export function buildSafeUploadFileName(
  originalName: string,
  mimeType?: string | null,
  signatureExt?: string | null
): string | null {
  // Prefer verified file signature when available
  const ext =
    signatureExt && ALLOWED_UPLOAD_EXTENSIONS.has(signatureExt)
      ? signatureExt
      : resolveSafeUploadExtension(originalName, mimeType);
  if (!ext) return null;
  if (ext === ".svg") return null;
  const rand = Math.random().toString(36).slice(2, 10);
  return `${Date.now()}-${rand}${ext}`;
}

export function assertUploadSize(size: number): boolean {
  return Number.isFinite(size) && size > 0 && size <= MAX_UPLOAD_BYTES;
}

/**
 * Persist an uploaded image under public/uploads/<folder> with a safe filename.
 * Rejects path traversal, oversized files, disallowed types, and non-image signatures.
 */
export async function saveSafeUploadedImage(
  file: File | Blob,
  folderName: string,
  originalName?: string
): Promise<
  | { ok: true; fileName: string; relativeUrl: string }
  | { ok: false; status: 400; message: string }
> {
  const size = "size" in file ? file.size : 0;
  if (!assertUploadSize(size)) {
    return { ok: false, status: 400, message: "Upload exceeds maximum allowed size" };
  }

  const name =
    originalName ||
    (typeof File !== "undefined" && file instanceof File ? file.name : "upload.jpg");
  const mime =
    typeof File !== "undefined" && file instanceof File
      ? file.type
      : (file as Blob).type;

  const buffer = Buffer.from(await file.arrayBuffer());
  const signature = detectImageSignature(buffer);
  if (!signature) {
    return { ok: false, status: 400, message: "Invalid upload file content" };
  }
  const signatureExt = EXT_FROM_SIGNATURE[signature];

  const fileName = buildSafeUploadFileName(
    name || "upload.jpg",
    mime,
    signatureExt
  );
  if (!fileName) {
    return { ok: false, status: 400, message: "Invalid upload file type" };
  }

  // Empty / "." folder writes to public/uploads root (legacy profile/employee URLs).
  const rawFolder = (folderName || "").replace(/\\/g, "/").trim();
  const safeFolder =
    !rawFolder || rawFolder === "."
      ? ""
      : path.basename(rawFolder);
  if (safeFolder === "..") {
    return { ok: false, status: 400, message: "Invalid upload folder" };
  }

  const uploadsRoot = path.join(
    /* turbopackIgnore: true */ process.cwd(),
    "public",
    "uploads"
  );
  const uploadDir = safeFolder
    ? path.join(/* turbopackIgnore: true */ uploadsRoot, safeFolder)
    : uploadsRoot;
  await fs.mkdir(uploadDir, { recursive: true });

  const filePath = path.join(/* turbopackIgnore: true */ uploadDir, fileName);
  const resolved = path.resolve(/* turbopackIgnore: true */ filePath);
  const resolvedDir = path.resolve(/* turbopackIgnore: true */ uploadDir);
  if (
    resolved !== resolvedDir &&
    !resolved.startsWith(resolvedDir + path.sep)
  ) {
    return { ok: false, status: 400, message: "Invalid upload path" };
  }

  await fs.writeFile(resolved, buffer);
  return {
    ok: true,
    fileName,
    relativeUrl: safeFolder
      ? `/uploads/${safeFolder}/${fileName}`
      : `/uploads/${fileName}`,
  };
}

export { MAX_UPLOAD_BYTES };
