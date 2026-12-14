import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { createImportantDate, listAdminImportantDates } from "../../../../server/db.ts";
import { validateImportantDatePayload } from "../../../../server/validators.ts";

export const prerender = false;

export const GET: APIRoute = async () => {
  const dates = await listAdminImportantDates(env.DB);
  return Response.json({ success: true, dates });
};

export const POST: APIRoute = async ({ request }) => {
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

  const date = await createImportantDate(env.DB, validated.data);
  return Response.json({ success: true, date }, { status: 201 });
};
