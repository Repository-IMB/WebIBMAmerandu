import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { deleteCategory, updateCategory } from "../../../../server/db.ts";

export const prerender = false;

function parseId(raw: string | undefined): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export const PUT: APIRoute = async ({ params, request }) => {
  const id = parseId(params.id);
  if (!id) return Response.json({ success: false, error: "ID inválido." }, { status: 400 });

  let body: { name?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, error: "JSON inválido." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (name.length < 2 || name.length > 80) {
    return Response.json(
      { success: false, error: "El nombre debe tener entre 2 y 80 caracteres." },
      { status: 400 }
    );
  }

  try {
    const category = await updateCategory(env.DB, id, name);
    if (!category) {
      return Response.json({ success: false, error: "Categoría no encontrada." }, { status: 404 });
    }
    return Response.json({ success: true, category });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("UNIQUE")) {
      return Response.json({ success: false, error: "Ya existe otra categoría con ese nombre." }, { status: 409 });
    }
    throw err;
  }
};

export const DELETE: APIRoute = async ({ params }) => {
  const id = parseId(params.id);
  if (!id) return Response.json({ success: false, error: "ID inválido." }, { status: 400 });

  const deleted = await deleteCategory(env.DB, id);
  if (!deleted) {
    return Response.json({ success: false, error: "Categoría no encontrada." }, { status: 404 });
  }
  return Response.json({ success: true });
};
