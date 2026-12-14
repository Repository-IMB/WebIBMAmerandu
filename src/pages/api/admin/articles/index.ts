import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { createArticle, listAdminArticles } from "../../../../server/db.ts";
import { validateArticlePayload } from "../../../../server/validators.ts";

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const status = url.searchParams.get("status") || undefined;
  const query = url.searchParams.get("q") || undefined;
  const rawCat = url.searchParams.get("categoryId");
  const categoryId = rawCat ? Number(rawCat) : undefined;

  const articles = await listAdminArticles(env.DB, { status, query, categoryId });
  return Response.json({ success: true, articles });
};

export const POST: APIRoute = async ({ request, locals }) => {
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

  const article = await createArticle(env.DB, {
    ...validated.data,
    authorUserId: locals.user?.id ?? null,
  });
  return Response.json({ success: true, article }, { status: 201 });
};
