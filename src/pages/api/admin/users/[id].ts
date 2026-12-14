import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { hashPassword, validatePasswordStrength } from "../../../../server/auth.ts";
import {
  countActiveAdmins,
  deleteUser,
  getUserById,
  updateUser,
  updateUserPassword,
} from "../../../../server/db.ts";

export const prerender = false;

function parseId(raw: string | undefined): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export const PATCH: APIRoute = async ({ params, request, locals }) => {
  if (locals.user?.role !== "admin") {
    return Response.json({ success: false, error: "Requiere permisos de administrador." }, { status: 403 });
  }

  const id = parseId(params.id);
  if (!id) return Response.json({ success: false, error: "ID inválido." }, { status: 400 });

  const target = await getUserById(env.DB, id);
  if (!target) return Response.json({ success: false, error: "Usuario no encontrado." }, { status: 404 });

  let body: { name?: unknown; role?: unknown; isActive?: unknown; newPassword?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, error: "JSON inválido." }, { status: 400 });
  }

  const isSelf = locals.user.id === id;
  if (isSelf && body.isActive === false) {
    return Response.json({ success: false, error: "No puedes desactivar tu propia cuenta." }, { status: 400 });
  }
  if (isSelf && body.role === "editor") {
    return Response.json({ success: false, error: "No puedes quitarte el rol de administrador." }, { status: 400 });
  }

  const removingAdminAccess =
    target.role === "admin" &&
    target.is_active === 1 &&
    (body.isActive === false || body.role === "editor");

  if (removingAdminAccess && (await countActiveAdmins(env.DB)) <= 1) {
    return Response.json(
      { success: false, error: "Debe quedar al menos un administrador activo." },
      { status: 400 }
    );
  }

  let name: string | undefined;
  if (typeof body.name === "string") {
    const trimmed = body.name.trim();
    if (trimmed.length < 2 || trimmed.length > 100) {
      return Response.json({ success: false, error: "El nombre debe tener entre 2 y 100 caracteres." }, { status: 400 });
    }
    name = trimmed;
  }

  const role =
    body.role === "admin" || body.role === "editor" ? body.role : undefined;
  const isActive = typeof body.isActive === "boolean" ? body.isActive : undefined;

  if (typeof body.newPassword === "string" && body.newPassword.length > 0) {
    const pwError = validatePasswordStrength(body.newPassword);
    if (pwError) {
      return Response.json({ success: false, error: pwError }, { status: 400 });
    }
    const nextHash = await hashPassword(body.newPassword);
    await updateUserPassword(env.DB, id, nextHash);
  }

  const updated = await updateUser(env.DB, id, { name, role, isActive });
  return Response.json({ success: true, user: updated });
};

export const DELETE: APIRoute = async ({ params, locals }) => {
  if (locals.user?.role !== "admin") {
    return Response.json({ success: false, error: "Requiere permisos de administrador." }, { status: 403 });
  }

  const id = parseId(params.id);
  if (!id) return Response.json({ success: false, error: "ID inválido." }, { status: 400 });

  if (locals.user.id === id) {
    return Response.json({ success: false, error: "No puedes eliminar tu propia cuenta." }, { status: 400 });
  }

  const target = await getUserById(env.DB, id);
  if (!target) return Response.json({ success: false, error: "Usuario no encontrado." }, { status: 404 });

  if (target.role === "admin" && target.is_active === 1 && (await countActiveAdmins(env.DB)) <= 1) {
    return Response.json(
      { success: false, error: "No se puede eliminar al último administrador activo." },
      { status: 400 }
    );
  }

  await deleteUser(env.DB, id);
  return Response.json({ success: true });
};
