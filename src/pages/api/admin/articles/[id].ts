import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { deleteArticle, getArticleById, updateArticle } from "../../../../server/db.ts";
import { validateArticlePayload } from "../../../../server/validators.ts";

export const prerender = false;

function parseId(raw: string | undefined): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export const GET: APIRoute = async ({ params }) => {
  const id = parseId(params.id);
  if (!id) return Response.json({ success: false, error: "ID inválido." }, { status: 400 });

  const article = await getArticleById(env.DB, id);
  if (!article) return Response.json({ success: false, error: "Artículo no encontrado." }, { status: 404 });

  return Response.json({ success: true, article });
};

export const PUT: APIRoute = async ({ params, request }) => {
  const id = parseId(params.id);
  if (!id) return Response.json({ success: false, error: "ID inválido." }, { status: 400 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, error: "JSON inválido." }, { status: 400 });
  }

  const validated = validateArticlePayload(body);
  if (!validated.ok) {
    return Response.json({ success: false, error: validated.error }, { status: 400 });
  }

  const article = await updateArticle(env.DB, id, validated.data);
  if (!article) {
    return Response.json({ success: false, error: "Artículo no encontrado." }, { status: 404 });
  }
  return Response.json({ success: true, article });
};

export const DELETE: APIRoute = async ({ params }) => {
  const id = parseId(params.id);
  if (!id) return Response.json({ success: false, error: "ID inválido." }, { status: 400 });

  const existing = await getArticleById(env.DB, id);
  if (!existing) {
    return Response.json({ success: false, error: "Artículo no encontrado." }, { status: 404 });
  }

  const deleted = await deleteArticle(env.DB, id);
  if (!deleted) {
    return Response.json({ success: false, error: "No se pudo eliminar el artículo." }, { status: 500 });
  }

  // Limpiar portada huérfana en R2 si ningún otro artículo la usa
  if (existing.coverImageKey) {
    const stillUsed = await env.DB
      .prepare("SELECT 1 FROM articles WHERE cover_image_key = ? LIMIT 1")
      .bind(existing.coverImageKey)
      .first();
    if (!stillUsed) {
      await env.MEDIA.delete(existing.coverImageKey).catch(() => {});
    }
  }

  return Response.json({ success: true });
};
