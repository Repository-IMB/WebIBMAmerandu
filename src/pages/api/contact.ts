import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { handleContactRequest, type ContactEnv } from "../../server/contact.ts";

export const prerender = false;

export const ALL: APIRoute = ({ request }) => {
  return handleContactRequest(request, env as ContactEnv);
};
