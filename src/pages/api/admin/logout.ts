import type { APIRoute } from "astro";

export const prerender = false;

export const POST: APIRoute = async ({ session }) => {
  session?.destroy();
  return Response.json({ success: true });
};
