/**
 * Validación de imágenes subidas mediante firma de bytes (magic bytes) y claves seguras en R2.
 */

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface DetectedImage {
  mime: "image/jpeg" | "image/png" | "image/webp" | "image/avif";
  ext: "jpg" | "png" | "webp" | "avif";
}

function asciiAt(bytes: Uint8Array, start: number, len: number): string {
  let out = "";
  for (let i = 0; i < len; i++) {
    out += String.fromCharCode(bytes[start + i] ?? 0);
  }
  return out;
}

export function detectImageType(bytes: Uint8Array): DetectedImage | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }

  // WebP: RIFF....WEBP
  if (asciiAt(bytes, 0, 4) === "RIFF" && asciiAt(bytes, 8, 4) === "WEBP") {
    return { mime: "image/webp", ext: "webp" };
  }

  // AVIF: ....ftypavif / ....ftypavis / ....ftypmif1 with avif brand
  if (asciiAt(bytes, 4, 4) === "ftyp") {
    const brand = asciiAt(bytes, 8, 4);
    if (brand === "avif" || brand === "avis") {
      return { mime: "image/avif", ext: "avif" };
    }
    if (brand === "mif1" && bytes.length >= 24) {
      const headerSlice = asciiAt(bytes, 12, Math.min(20, bytes.length - 12));
      if (headerSlice.includes("avif") || headerSlice.includes("avis")) {
        return { mime: "image/avif", ext: "avif" };
      }
    }
  }

  return null;
}

export function validateImageBytes(
  bytes: Uint8Array
): { ok: true; image: DetectedImage } | { ok: false; code: "EMPTY_FILE" | "FILE_TOO_LARGE" | "UNSUPPORTED_IMAGE_TYPE" } {
  if (!bytes || bytes.length === 0) {
    return { ok: false, code: "EMPTY_FILE" };
  }
  if (bytes.length > MAX_IMAGE_BYTES) {
    return { ok: false, code: "FILE_TOO_LARGE" };
  }
  const detected = detectImageType(bytes);
  if (!detected) {
    return { ok: false, code: "UNSUPPORTED_IMAGE_TYPE" };
  }
  return { ok: true, image: detected };
}

export function buildMediaKey(ext: DetectedImage["ext"]): string {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `uploads/${year}/${month}/${crypto.randomUUID()}.${ext}`;
}

export function isValidMediaKey(key: string): boolean {
  return /^uploads\/\d{4}\/\d{2}\/[a-f0-9-]{36}\.(jpg|png|webp|avif)$/i.test(key);
}

export function mediaUrlForKey(key: string | null | undefined): string | null {
  if (!key) return null;
  return `/media/${key}`;
}
