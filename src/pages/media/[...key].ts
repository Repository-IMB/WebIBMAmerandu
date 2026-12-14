import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { isValidMediaKey } from "../../server/media.ts";

export const prerender = false;

export const GET: APIRoute = async ({ params, request }) => {
  const key = params.key ?? "";
  if (!isValidMediaKey(key)) {
    return new Response("Not Found", { status: 404 });
  }

  const object = await env.MEDIA.get(key);
  if (!object) {
    return new Response("Not Found", { status: 404 });
  }

  const etag = object.httpEtag;
  const ifNoneMatch = request.headers.get("If-None-Match");
  if (ifNoneMatch && etag && ifNoneMatch === etag) {
    return new Response(null, { status: 304 });
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/octet-stream");
  }
  headers.set("ETag", etag);
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  headers.set("X-Content-Type-Options", "nosniff");

  return new Response(object.body, { status: 200, headers });
};
