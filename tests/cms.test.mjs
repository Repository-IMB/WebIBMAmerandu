import { test } from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword, isSameOriginRequest } from "../src/server/auth.ts";
import { sanitizeArticleHtml, isSafeHttpUrl } from "../src/server/sanitize.ts";
import { validateImageBytes, isValidMediaKey, buildMediaKey } from "../src/server/media.ts";
import { slugify, parseDateParts, formatShortDate, formatLongDate } from "../src/server/slug.ts";
import { validateArticlePayload, validateImportantDatePayload } from "../src/server/validators.ts";

test("hashes and verifies passwords with unique PBKDF2 salts", async () => {
  const hash1 = await hashPassword("Amerandu2026!");
  const hash2 = await hashPassword("Amerandu2026!");
  assert.notEqual(hash1, hash2);
  assert.ok(hash1.startsWith("pbkdf2$100000$"));
  assert.equal(await verifyPassword("Amerandu2026!", hash1), true);
  assert.equal(await verifyPassword("WrongPassword", hash1), false);
  assert.equal(await verifyPassword("Amerandu2026!", "invalid-format"), false);
});

test("enforces same-origin requests for anti-CSRF protection", () => {
  const same = new Request("https://amerandu.com/api/admin/articles", {
    method: "POST",
    headers: { Origin: "https://amerandu.com" },
  });
  const foreign = new Request("https://amerandu.com/api/admin/articles", {
    method: "POST",
    headers: { Origin: "https://evil.example" },
  });
  const missing = new Request("https://amerandu.com/api/admin/articles", { method: "POST" });

  assert.equal(isSameOriginRequest(same), true);
  assert.equal(isSameOriginRequest(foreign), false);
  assert.equal(isSameOriginRequest(missing), false);
});

test("sanitizes editorial HTML strictly against XSS while keeping safe markup", () => {
  const dirty = `
    <h1>Título interno</h1>
    <p onclick="alert(1)">Hola <strong>mundo</strong></p>
    <script>alert('xss')</script>
    <iframe src="https://evil.example"></iframe>
    <a href="javascript:alert(1)">malo</a>
    <a href="https://amerandu.com/articulos" onclick="steal()">bueno</a>
    <img src="/media/uploads/2026/12/test.webp" alt="Portada" onerror="alert(1)" />
    <img src="javascript:alert(1)" alt="malo" />
    <p style="text-align: justify; background: url(javascript:alert(1))">Texto justificado</p>
    <h2 style="text-align: center">Subtítulo centrado</h2>
    <p style="color: red; position: fixed">Sin alineación válida</p>
    <blockquote><p>Una cita valiosa</p></blockquote>
  `;
  const clean = sanitizeArticleHtml(dirty);

  assert.ok(clean.includes("<h2>Título interno</h2>"));
  assert.ok(clean.includes("<p>Hola <strong>mundo</strong></p>"));
  assert.ok(clean.includes('<p style="text-align: justify">Texto justificado</p>'));
  assert.ok(clean.includes('<h2 style="text-align: center">Subtítulo centrado</h2>'));
  assert.ok(clean.includes("<p>Sin alineación válida</p>"));
  assert.ok(!clean.includes("position: fixed"));
  assert.ok(!clean.includes("background:"));
  assert.ok(clean.includes('<a href="https://amerandu.com/articulos" target="_blank" rel="noopener noreferrer">bueno</a>'));
  assert.ok(clean.includes('<img src="/media/uploads/2026/12/test.webp" alt="Portada" loading="lazy" decoding="async" />'));
  assert.ok(clean.includes("<blockquote><p>Una cita valiosa</p></blockquote>"));
  assert.ok(!clean.includes("<script"));
  assert.ok(!clean.includes("<iframe"));
  assert.ok(!clean.includes("javascript:"));
  assert.ok(!clean.includes("onclick"));
  assert.ok(!clean.includes("onerror"));
});

test("validates image magic bytes and rejects disguised non-image files", () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 1, 2, 3, 4, 5, 6, 7]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const webp = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50,
  ]);
  const avif = new Uint8Array([
    0, 0, 0, 0x1c, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66, 0, 0, 0, 0,
  ]);
  const fakeScript = new TextEncoder().encode("<svg onload=alert(1)>fake image</svg>");

  assert.deepEqual(validateImageBytes(jpeg), { ok: true, image: { mime: "image/jpeg", ext: "jpg" } });
  assert.deepEqual(validateImageBytes(png), { ok: true, image: { mime: "image/png", ext: "png" } });
  assert.deepEqual(validateImageBytes(webp), { ok: true, image: { mime: "image/webp", ext: "webp" } });
  assert.deepEqual(validateImageBytes(avif), { ok: true, image: { mime: "image/avif", ext: "avif" } });
  assert.deepEqual(validateImageBytes(fakeScript), { ok: false, code: "UNSUPPORTED_IMAGE_TYPE" });

  const key = buildMediaKey("webp");
  assert.equal(isValidMediaKey(key), true);
  assert.equal(isValidMediaKey("../secret.txt"), false);
});

test("generates Spanish-friendly slugs and formats dates without timezone shift", () => {
  assert.equal(slugify("Crónica de Otoño: ¡Ñandú y poesía!"), "cronica-de-otono-nandu-y-poesia");
  assert.deepEqual(parseDateParts("2026-05-15"), { day: "15", month: "Mayo", year: "2026" });
  assert.equal(formatShortDate("2026-09-11"), "11/09/2026");
  assert.equal(formatLongDate("2026-05-05"), "5 de mayo de 2026");
});

test("validates article and important date payloads", () => {
  const validArticle = validateArticlePayload({
    title: "El ensayo latinoamericano hoy",
    authorName: "Camila Torres",
    excerpt: "Una mirada breve sobre los desafíos actuales de la narrativa y el ensayo en América Latina.",
    contentHtml: "<p>Contenido editorial completo del artículo para publicar.</p>",
    status: "published",
    publishedAt: "2026-12-14",
    categoryIds: [1, 2, 2],
  });
  assert.equal(validArticle.ok, true);
  if (validArticle.ok) {
    assert.equal(validArticle.data.slug, "el-ensayo-latinoamericano-hoy");
    assert.deepEqual(validArticle.data.categoryIds, [1, 2]);
  }

  const emptyPublished = validateArticlePayload({
    title: "Sin contenido",
    authorName: "Ana",
    excerpt: "Resumen",
    contentHtml: "<script>alert(1)</script>",
    status: "published",
  });
  assert.equal(emptyPublished.ok, false);

  const validDate = validateImportantDatePayload({
    eventDate: "2026-12-20",
    title: "Encuentro de diciembre",
    description: "Conversatorio virtual abierto para nuevos lectores.",
    linkUrl: "https://amerandu.com/registro",
    isActive: true,
  });
  assert.equal(validDate.ok, true);

  const badUrlDate = validateImportantDatePayload({
    eventDate: "2026-12-20",
    title: "Encuentro",
    description: "Descripción válida",
    linkUrl: "javascript:alert(1)",
  });
  assert.equal(badUrlDate.ok, false);
  assert.equal(isSafeHttpUrl("https://amerandu.com"), true);
  assert.equal(isSafeHttpUrl("javascript:alert(1)"), false);
});
