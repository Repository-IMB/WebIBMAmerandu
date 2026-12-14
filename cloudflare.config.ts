import { bindings, defineConfig } from "cf/config";

export default defineConfig((ctx) => ({
  worker: {
    name: "webibmamerandu",
    compatibilityDate: "2026-12-14",
    domains: ["amerandu.com", "www.amerandu.com"],
    env: {
      SESSION: bindings.kv({ id: "ab92b804cd1c43bcbdf38509b9ec12fd" }),
      MAIL_GATEWAY_URL: bindings.secret(),
      MAIL_GATEWAY_TOKEN: bindings.secret(),
      MAIL_GATEWAY_FROM: bindings.secret(),
      // En desarrollo y previews usa el destinatario de pruebas; en producción usa los del club.
      MAIL_ENV: bindings.text(ctx.mode === "development" || ctx.isPreview ? "local" : "production"),
    },
  },
}));
