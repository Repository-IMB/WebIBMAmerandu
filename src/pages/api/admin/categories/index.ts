import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { createCategory, listCategories } from "../../../../server/db.ts";

export const prerender = false;

export const GET: APIRoute = async () => {
  const categories = await listCategories(env.DB, false);
  return Response.json({ success: true, categories });
};

export const POST: APIRoute = async ({ request }) => {
  let body: { name?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, error: "JSON inválido." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (name.length < 2 || name.length > 80) {
    return Response.json(
      { success: false, error: "El nombre de la categoría debe tener entre 2 y 80 caracteres." },
      { status: 400 }
    );
  }

  try {
    const category = await createCategory(env.DB, name);
    return Response.json({ success: true, category }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("UNIQUE")) {
      return Response.json({ success: false, error: "Ya existe una categoría con ese nombre." }, { status: 409 });
    }
    throw err;
  }
};
