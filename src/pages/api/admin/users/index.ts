import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import {
  hashPassword,
  validateEmail,
  validatePasswordStrength,
} from "../../../../server/auth.ts";
import { createUser, listUsers } from "../../../../server/db.ts";

export const prerender = false;

export const GET: APIRoute = async ({ locals }) => {
  if (locals.user?.role !== "admin") {
    return Response.json({ success: false, error: "Requiere permisos de administrador." }, { status: 403 });
  }
  const users = await listUsers(env.DB);
  return Response.json({ success: true, users });
};

export const POST: APIRoute = async ({ request, locals }) => {
  if (locals.user?.role !== "admin") {
    return Response.json({ success: false, error: "Requiere permisos de administrador." }, { status: 403 });
  }

  let body: { email?: unknown; name?: unknown; password?: unknown; role?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, error: "JSON inválido." }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const role: "admin" | "editor" = body.role === "admin" ? "admin" : "editor";

  if (!validateEmail(email)) {
    return Response.json({ success: false, error: "Correo electrónico inválido." }, { status: 400 });
  }
  if (name.length < 2 || name.length > 100) {
    return Response.json({ success: false, error: "El nombre debe tener entre 2 y 100 caracteres." }, { status: 400 });
  }
  const pwError = validatePasswordStrength(password);
  if (pwError) {
    return Response.json({ success: false, error: pwError }, { status: 400 });
  }

  try {
    const passwordHash = await hashPassword(password);
    const user = await createUser(env.DB, { email, name, passwordHash, role });
    return Response.json({ success: true, user }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("UNIQUE")) {
      return Response.json({ success: false, error: "Ya existe un usuario con ese correo." }, { status: 409 });
    }
    throw err;
  }
};
