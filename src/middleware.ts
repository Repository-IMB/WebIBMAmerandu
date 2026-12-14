import { defineMiddleware } from "astro:middleware";
import { env } from "cloudflare:workers";
import { isSameOriginRequest } from "./server/auth.ts";
import { ensureSchema, getUserById } from "./server/db.ts";

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;
  const isAdminPage = pathname === "/admin" || pathname.startsWith("/admin/");
  const isAdminApi = pathname.startsWith("/api/admin/");

  if (!isAdminPage && !isAdminApi) {
    return next();
  }

  await ensureSchema(env.DB).catch(() => {});

  // Protección anti-CSRF en todas las mutaciones del panel administrativo
  if (isAdminApi && WRITE_METHODS.has(context.request.method)) {
    if (!isSameOriginRequest(context.request)) {
      return Response.json(
        { success: false, error: "Origen de solicitud no permitido." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }
  }

  const isPublicAdminRoute =
    pathname === "/admin/login" || pathname === "/api/admin/login";

  const sessionUser = await context.session?.get("user");
  if (sessionUser?.id) {
    try {
      const freshUser = await getUserById(env.DB, sessionUser.id);
      if (freshUser && freshUser.is_active === 1) {
        context.locals.user = {
          id: freshUser.id,
          email: freshUser.email,
          name: freshUser.name,
          role: freshUser.role,
        };
      } else {
        context.session?.destroy();
      }
    } catch {
      // Si la BD no está inicializada todavía, tratar como no autenticado
      context.locals.user = undefined;
    }
  }

  if (!isPublicAdminRoute && !context.locals.user) {
    if (isAdminApi) {
      return Response.json(
        { success: false, error: "Sesión expirada o no autenticado." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }
    const nextPath = encodeURIComponent(pathname + context.url.search);
    return context.redirect(`/admin/login?next=${nextPath}`);
  }

  // Si ya está autenticado y entra a /admin/login, redirigir al panel
  if (pathname === "/admin/login" && context.locals.user) {
    return context.redirect("/admin");
  }

  const response = await next();
  response.headers.set("Cache-Control", "no-store");
  return response;
});
