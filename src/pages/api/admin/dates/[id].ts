import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { deleteImportantDate, updateImportantDate } from "../../../../server/db.ts";
import { validateImportantDatePayload } from "../../../../server/validators.ts";

export const prerender = false;

function parseId(raw: string | undefined): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export const PUT: APIRoute = async ({ params, request }) => {
  const id = parseId(params.id);
  if (!id) return Response.json({ success: false, error: "ID inválido." }, { status: 400 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, error: "JSON inválido." }, { status: 400 });
  }

  const validated = validateImportantDatePayload(body);
  if (!validated.ok) {
    return Response.json({ success: false, error: validated.error }, { status: 400 });
  }

  const date = await updateImportantDate(env.DB, id, validated.data);
  if (!date) {
    return Response.json({ success: false, error: "Fecha no encontrada." }, { status: 404 });
  }
  return Response.json({ success: true, date });
};

export const DELETE: APIRoute = async ({ params }) => {
  const id = parseId(params.id);
  if (!id) return Response.json({ success: false, error: "ID inválido." }, { status: 400 });

  const deleted = await deleteImportantDate(env.DB, id);
  if (!deleted) {
    return Response.json({ success: false, error: "Fecha no encontrada." }, { status: 404 });
  }
  return Response.json({ success: true });
};
