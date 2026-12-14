import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import {
  hashPassword,
  validatePasswordStrength,
  verifyPassword,
} from "../../../server/auth.ts";
import { getUserById, updateUser, updateUserPassword } from "../../../server/db.ts";

export const prerender = false;

export const GET: APIRoute = async ({ locals }) => {
  return Response.json({ success: true, user: locals.user });
};

export const PATCH: APIRoute = async ({ request, locals, session }) => {
  const currentUser = locals.user;
  if (!currentUser) {
    return Response.json({ success: false, error: "No autenticado." }, { status: 401 });
  }

  let body: { name?: unknown; currentPassword?: unknown; newPassword?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, error: "JSON inválido." }, { status: 400 });
  }

  let updatedName = currentUser.name;
  if (typeof body.name === "string") {
    const trimmed = body.name.trim();
    if (trimmed.length < 2 || trimmed.length > 100) {
      return Response.json({ success: false, error: "El nombre debe tener entre 2 y 100 caracteres." }, { status: 400 });
    }
    await updateUser(env.DB, currentUser.id, { name: trimmed });
    updatedName = trimmed;
  }

  if (body.newPassword !== undefined) {
    const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
    const pwError = validatePasswordStrength(newPassword);
    if (pwError) {
      return Response.json({ success: false, error: pwError }, { status: 400 });
    }
    const dbUser = await getUserById(env.DB, currentUser.id);
    if (!dbUser || !(await verifyPassword(currentPassword, dbUser.password_hash))) {
      return Response.json({ success: false, error: "La contraseña actual es incorrecta." }, { status: 400 });
    }
    const nextHash = await hashPassword(newPassword);
    await updateUserPassword(env.DB, currentUser.id, nextHash);
    await session?.regenerate();
  }

  session?.set("user", {
    id: currentUser.id,
    email: currentUser.email,
    name: updatedName,
    role: currentUser.role,
  });

  return Response.json({
    success: true,
    user: { ...currentUser, name: updatedName },
  });
};
