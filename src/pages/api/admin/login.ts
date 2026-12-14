import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import {
  clearLoginFailures,
  isLoginRateLimited,
  recordLoginFailure,
  validateEmail,
  verifyPassword,
} from "../../../server/auth.ts";
import { ensureBootstrapAdmin, getUserByEmail } from "../../../server/db.ts";

export const prerender = false;

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 días

export const POST: APIRoute = async ({ request, session, clientAddress }) => {
  let body: { email?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, error: "Solicitud inválida." }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!validateEmail(email) || !password || password.length > 128) {
    return Response.json({ success: false, error: "Credenciales inválidas." }, { status: 400 });
  }

  const ip = clientAddress || request.headers.get("cf-connecting-ip") || "unknown";
  const limitKey = `${ip}:${email}`;

  if (await isLoginRateLimited(env.SESSION, limitKey)) {
    return Response.json(
      { success: false, error: "Demasiados intentos fallidos. Intenta nuevamente en 15 minutos." },
      { status: 429 }
    );
  }

  await ensureBootstrapAdmin(env.DB, env as unknown as Record<string, unknown>);

  const user = await getUserByEmail(env.DB, email);
  if (!user || user.is_active !== 1 || !(await verifyPassword(password, user.password_hash))) {
    await recordLoginFailure(env.SESSION, limitKey);
    return Response.json(
      { success: false, error: "Correo o contraseña incorrectos." },
      { status: 401 }
    );
  }

  await clearLoginFailures(env.SESSION, limitKey);
  await session?.regenerate();
  session?.set(
    "user",
    { id: user.id, email: user.email, name: user.name, role: user.role },
    { ttl: SESSION_TTL_SECONDS }
  );

  return Response.json({
    success: true,
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
  });
};
