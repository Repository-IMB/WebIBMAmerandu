/**
 * Validación y normalización de payloads de artículos, categorías y fechas importantes.
 */
import { isValidMediaKey } from "./media.ts";
import { isSafeHttpUrl, sanitizeArticleHtml, stripHtmlToText } from "./sanitize.ts";
import { isIsoDate, slugify } from "./slug.ts";

export interface ValidatedArticlePayload {
  title: string;
  slug: string;
  excerpt: string;
  contentHtml: string;
  authorName: string;
  coverImageKey: string | null;
  coverImageAlt: string;
  status: "draft" | "published";
  publishedAt: string | null;
  categoryIds: number[];
}

export function validateArticlePayload(
  raw: Record<string, unknown>
): { ok: true; data: ValidatedArticlePayload } | { ok: false; error: string } {
  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  if (title.length < 3 || title.length > 200) {
    return { ok: false, error: "El título debe tener entre 3 y 200 caracteres." };
  }

  const authorName = typeof raw.authorName === "string" ? raw.authorName.trim() : "";
  if (authorName.length < 2 || authorName.length > 120) {
    return { ok: false, error: "El autor debe tener entre 2 y 120 caracteres." };
  }

  const rawContent = typeof raw.contentHtml === "string" ? raw.contentHtml : "";
  if (rawContent.length > 200_000) {
    return { ok: false, error: "El contenido del artículo excede el límite permitido." };
  }
  const contentHtml = sanitizeArticleHtml(rawContent);
  const plainText = stripHtmlToText(contentHtml);

  const status: "draft" | "published" = raw.status === "published" ? "published" : "draft";
  if (status === "published" && plainText.length < 10) {
    return { ok: false, error: "Agrega contenido antes de publicar el artículo." };
  }

  let excerpt = typeof raw.excerpt === "string" ? raw.excerpt.trim() : "";
  if (!excerpt && plainText) {
    excerpt = plainText.slice(0, 220).trim();
  }
  if (excerpt.length > 350) {
    return { ok: false, error: "La introducción no debe superar los 350 caracteres (máx. ~3 renglones)." };
  }
  if (status === "published" && excerpt.length < 10) {
    return { ok: false, error: "Agrega una breve introducción antes de publicar." };
  }

  const rawSlug = typeof raw.slug === "string" && raw.slug.trim() ? raw.slug.trim() : title;
  const slug = slugify(rawSlug, 90);

  let coverImageKey: string | null = null;
  if (typeof raw.coverImageKey === "string" && raw.coverImageKey.trim()) {
    const key = raw.coverImageKey.trim();
    if (!isValidMediaKey(key)) {
      return { ok: false, error: "La clave de la imagen de portada no es válida." };
    }
    coverImageKey = key;
  }

  const coverImageAlt =
    typeof raw.coverImageAlt === "string" ? raw.coverImageAlt.trim().slice(0, 250) : "";

  let publishedAt: string | null = null;
  if (typeof raw.publishedAt === "string" && raw.publishedAt.trim()) {
    const dateVal = raw.publishedAt.trim().slice(0, 10);
    if (!isIsoDate(dateVal)) {
      return { ok: false, error: "La fecha de publicación debe tener formato AAAA-MM-DD." };
    }
    publishedAt = dateVal;
  }

  const categoryIds: number[] = [];
  if (Array.isArray(raw.categoryIds)) {
    for (const item of raw.categoryIds) {
      const n = Number(item);
      if (Number.isInteger(n) && n > 0) {
        categoryIds.push(n);
      }
    }
  }

  return {
    ok: true,
    data: {
      title,
      slug,
      excerpt,
      contentHtml,
      authorName,
      coverImageKey,
      coverImageAlt,
      status,
      publishedAt,
      categoryIds: [...new Set(categoryIds)],
    },
  };
}

export interface ValidatedDatePayload {
  eventDate: string;
  title: string;
  description: string;
  linkUrl: string | null;
  isActive: boolean;
}

export function validateImportantDatePayload(
  raw: Record<string, unknown>
): { ok: true; data: ValidatedDatePayload } | { ok: false; error: string } {
  const eventDate = typeof raw.eventDate === "string" ? raw.eventDate.trim().slice(0, 10) : "";
  if (!isIsoDate(eventDate)) {
    return { ok: false, error: "Selecciona una fecha válida (AAAA-MM-DD)." };
  }

  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  if (title.length < 2 || title.length > 140) {
    return { ok: false, error: "El título debe tener entre 2 y 140 caracteres." };
  }

  const description = typeof raw.description === "string" ? raw.description.trim() : "";
  if (description.length < 5 || description.length > 400) {
    return { ok: false, error: "La descripción debe tener entre 5 y 400 caracteres." };
  }

  let linkUrl: string | null = null;
  if (typeof raw.linkUrl === "string" && raw.linkUrl.trim()) {
    const candidate = raw.linkUrl.trim();
    if (!isSafeHttpUrl(candidate)) {
      return { ok: false, error: "El enlace debe comenzar con https:// o http://." };
    }
    linkUrl = candidate;
  }

  const isActive = raw.isActive !== false;

  return {
    ok: true,
    data: { eventDate, title, description, linkUrl, isActive },
  };
}
