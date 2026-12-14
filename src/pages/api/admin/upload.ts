import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import {
  buildMediaKey,
  MAX_IMAGE_BYTES,
  mediaUrlForKey,
  validateImageBytes,
} from "../../../server/media.ts";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  const contentType = request.headers.get("Content-Type") || "";
  if (!contentType.includes("multipart/form-data")) {
    return Response.json(
      { success: false, error: "Envía la imagen usando multipart/form-data." },
      { status: 415 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json({ success: false, error: "No se pudo leer el archivo enviado." }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return Response.json({ success: false, error: "Falta el campo 'file'." }, { status: 400 });
  }

  if (file.size > MAX_IMAGE_BYTES) {
    return Response.json(
      { success: false, error: "La imagen supera el límite máximo de 5 MB." },
      { status: 413 }
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const validation = validateImageBytes(bytes);
  if (!validation.ok) {
    const messages: Record<typeof validation.code, string> = {
      EMPTY_FILE: "El archivo está vacío.",
      FILE_TOO_LARGE: "La imagen supera el límite máximo de 5 MB.",
      UNSUPPORTED_IMAGE_TYPE: "Formato no permitido. Usa JPG, PNG, WebP o AVIF.",
    };
    return Response.json(
      { success: false, error: messages[validation.code] },
      { status: validation.code === "FILE_TOO_LARGE" ? 413 : 400 }
    );
  }

  const key = buildMediaKey(validation.image.ext);
  await env.MEDIA.put(key, bytes, {
    httpMetadata: {
      contentType: validation.image.mime,
      cacheControl: "public, max-age=31536000, immutable",
    },
  });

  return Response.json(
    {
      success: true,
      key,
      url: mediaUrlForKey(key),
      mime: validation.image.mime,
    },
    { status: 201 }
  );
};
