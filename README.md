# Amerandú

Sitio web de un club de lectura y pensamiento latinoamericano, construido con
**Astro 7, React y Tailwind CSS** y desplegado en **Cloudflare Workers**.

Las páginas públicas se prerrenderizan como assets estáticos y las rutas del
servidor (`/api/contact` y el futuro panel administrativo) corren en el Worker.
React aporta el menú, las preguntas frecuentes y el formulario. Las animaciones
respetan la preferencia de movimiento reducido.

## Desarrollo

Requiere **Node.js >=22.23.4** (ver `.node-version`).

```sh
npm install
npm run dev
```

| Comando | Uso |
| --- | --- |
| `npm run dev` | Desarrollo local en `workerd` (`localhost:4321`, incluye `/api/contact`) |
| `npm run build` | Compila assets estáticos y el bundle del Worker |
| `npm run preview` | Previsualiza el build final en el runtime local de Workers |
| `npm run deploy` | Compila y despliega el Worker con `cf deploy` |
| `npm run generate-types` | Genera `.cloudflare/types/index.d.ts` desde `cloudflare.config.ts` |
| `npm run seed:admin` | Genera SQL (o aplica con `--local`) para crear el usuario admin inicial |
| `npm test` | Pruebas unitarias de la API de contacto, auth, sanitización y media |

## Formulario y variables

Copia `.env.example` a `.dev.vars` para desarrollo local y completa:

- `MAIL_GATEWAY_URL`: URL del gateway, base o terminada en `/send`.
- `MAIL_GATEWAY_TOKEN`: token del proyecto del gateway, no la API key de Brevo.
- `MAIL_GATEWAY_FROM`: remitente autorizado por el gateway y el proveedor de correo.

En desarrollo y previews, `cloudflare.config.ts` fija `MAIL_ENV="local"` para
usar el destinatario de pruebas; en producción usa los destinatarios del club.

El formulario de voluntariado admite un CV opcional PDF, DOC o DOCX de hasta
5 MB. Los archivos se validan y se envían adjuntos; no se almacenan en el sitio.

## Organización

- `cloudflare.config.ts`: definición del Worker (`webibmamerandu`), bindings (`DB`, `MEDIA`, `SESSION`) y secretos.
- `migrations/0001_initial.sql`: esquema inicial de D1 (`users`, `categories`, `articles`, `article_categories`, `important_dates`).
- `src/middleware.ts`: protección de `/admin/*` y `/api/admin/*` (sesiones KV + anti-CSRF).
- `src/pages/articulos/`, `src/pages/eventos.astro`: páginas públicas de artículos y cronograma.
- `src/pages/admin/` y `src/components/admin/`: panel administrativo con editor visual TipTap.
- `src/pages/api/admin/` y `src/pages/media/[...key].ts`: APIs del panel y servicio de imágenes R2.
- `src/pages/api/contact.ts`: endpoint SSR (`POST /api/contact`) en el Worker.
- `src/server/`: autenticación, sanitización HTML, validación de imágenes, D1 y correo.

## Panel administrativo (`/admin`)

1. Crea tu usuario administrador inicial en local (tras arrancar `npm run dev` una vez):
   ```sh
   npm run seed:admin -- --local --email admin@amerandu.com --name "Administrador" --password "TuClaveSegura123"
   ```
2. En producción, ejecuta `npm run seed:admin -- --email ... --name ... --password ...` (sin `--local`) y pega el `INSERT` resultante en **Cloudflare Dashboard → D1 → amerandu-db → Console**.
3. Inicia sesión en `/admin/login`.

## Despliegue

El Worker se despliega en **Cloudflare Workers** mediante `cloudflare.config.ts`:

- **Build command:** `npm run build`
- **Deploy command:** `npx cf deploy --prebuilt --force` (o `npx cf deploy` en local)
- **Node.js:** `>=22.23.4` (definido en `.node-version`)

Configura los secretos (`MAIL_GATEWAY_URL`, `MAIL_GATEWAY_TOKEN`,
`MAIL_GATEWAY_FROM`) en el Worker de Cloudflare. `.env` y `.dev.vars` son
locales y están excluidos de Git.
