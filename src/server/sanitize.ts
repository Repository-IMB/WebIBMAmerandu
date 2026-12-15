/**
 * Sanitizador estricto por lista blanca para HTML editorial de artículos y validación de URLs.
 * Evita XSS almacenado sin depender de librerías DOM incompatibles con workerd.
 */

const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "hr",
  "h2",
  "h3",
  "h4",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "blockquote",
  "ul",
  "ol",
  "li",
  "a",
  "img",
  "code",
  "pre",
  "figure",
  "figcaption",
]);

const VOID_TAGS = new Set(["br", "hr", "img"]);
const ALIGNABLE_TAGS = new Set(["p", "h2", "h3", "h4"]);
const ALLOWED_ALIGNMENTS = new Set(["left", "center", "right", "justify"]);
const DROP_WITH_CONTENT = /<(script|style|iframe|object|embed|svg|math|form|textarea|select|button|template|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi;
const DROP_SELF_CLOSING_DANGEROUS = /<(script|style|iframe|object|embed|svg|math|form|input|button|link|meta|base)\b[^>]*\/?>/gi;
const HTML_COMMENTS = /<!--[\s\S]*?-->/g;

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function decodeBasicEntities(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    });
}

function extractAttributes(rawAttrs: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z][a-zA-Z0-9:-]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(rawAttrs)) !== null) {
    const name = match[1].toLowerCase();
    const rawVal = match[2] ?? match[3] ?? match[4] ?? "";
    attrs[name] = decodeBasicEntities(rawVal).trim();
  }
  return attrs;
}

export function isSafeHttpUrl(url: string): boolean {
  if (!url || url.length > 500) return false;
  // Eliminar caracteres de control antes de validar protocolo
  if (/[\x00-\x1f\x7f]/.test(url)) return false;
  try {
    const parsed = new URL(url);
    return (parsed.protocol === "https:" || parsed.protocol === "http:") && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

function sanitizeHref(raw: string | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[\x00-\x20\x7f]/g, "");
  if (cleaned.startsWith("/") && !cleaned.startsWith("//")) {
    return cleaned.slice(0, 500);
  }
  if (cleaned.toLowerCase().startsWith("mailto:")) {
    const addr = cleaned.slice(7);
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr) ? `mailto:${addr}` : null;
  }
  return isSafeHttpUrl(cleaned) ? cleaned : null;
}

function sanitizeImgSrc(raw: string | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[\x00-\x20\x7f]/g, "");
  if (cleaned.startsWith("/media/") && !cleaned.includes("..")) {
    return cleaned.slice(0, 500);
  }
  return isSafeHttpUrl(cleaned) && cleaned.startsWith("https://") ? cleaned : null;
}

function extractSafeTextAlign(rawAttrs: string): string | null {
  const attrs = extractAttributes(rawAttrs);
  const style = attrs.style;
  if (!style) return null;
  const match = /(?:^|;)\s*text-align\s*:\s*([a-z]+)\s*(?:;|$)/i.exec(style);
  if (!match) return null;
  const value = match[1].toLowerCase();
  return ALLOWED_ALIGNMENTS.has(value) ? value : null;
}

export function sanitizeArticleHtml(html: string): string {
  if (typeof html !== "string") return "";

  let cleaned = html
    .replace(HTML_COMMENTS, "")
    .replace(DROP_WITH_CONTENT, "")
    .replace(DROP_SELF_CLOSING_DANGEROUS, "");

  // Normalizar h1 a h2 para mantener jerarquía semántica dentro del artículo
  cleaned = cleaned.replace(/<(\/?)h1(\b[^>]*)>/gi, "<$1h2$2>");

  cleaned = cleaned.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>/g, (_full, closing: string, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) {
      return "";
    }
    if (closing) {
      return VOID_TAGS.has(tag) ? "" : `</${tag}>`;
    }

    if (tag === "a") {
      const attrs = extractAttributes(rawAttrs);
      const href = sanitizeHref(attrs.href);
      if (!href) return "";
      const isExternal = href.startsWith("http://") || href.startsWith("https://");
      const targetAttr = isExternal ? ' target="_blank" rel="noopener noreferrer"' : "";
      return `<a href="${escapeAttr(href)}"${targetAttr}>`;
    }

    if (tag === "img") {
      const attrs = extractAttributes(rawAttrs);
      const src = sanitizeImgSrc(attrs.src);
      if (!src) return "";
      const alt = escapeAttr((attrs.alt ?? "").slice(0, 300));
      const title = attrs.title ? ` title="${escapeAttr(attrs.title.slice(0, 200))}"` : "";
      return `<img src="${escapeAttr(src)}" alt="${alt}"${title} loading="lazy" decoding="async" />`;
    }

    if (VOID_TAGS.has(tag)) {
      return `<${tag} />`;
    }

    if (ALIGNABLE_TAGS.has(tag)) {
      const align = extractSafeTextAlign(rawAttrs);
      if (align) {
        return `<${tag} style="text-align: ${align}">`;
      }
    }

    return `<${tag}>`;
  });

  return cleaned.trim();
}

export function stripHtmlToText(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
