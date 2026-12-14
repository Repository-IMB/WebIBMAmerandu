import { bindings, defineConfig } from "cf/config";

export default defineConfig((ctx) => ({
  worker: {
    name: "amerandu-web",
    compatibilityDate: "2026-12-01",
    env: {
      MAIL_GATEWAY_URL: bindings.secret(),
      MAIL_GATEWAY_TOKEN: bindings.secret(),
      MAIL_GATEWAY_FROM: bindings.secret(),
      // En desarrollo y previews usa el destinatario de pruebas; en producción usa los del club.
      MAIL_ENV: bindings.text(ctx.mode === "development" || ctx.isPreview ? "local" : "production"),
    },
  },
}));
