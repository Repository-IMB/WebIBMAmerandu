/**
 * Script para generar el SQL (y hash PBKDF2-SHA256) del usuario administrador inicial.
 *
 * Uso para producción (copia el SQL resultante en Cloudflare Dashboard → D1 → Console):
 *   npm run seed:admin -- --email admin@amerandu.com --name "Administrador" --password "TuPasswordSegura123"
 *
 * Uso para desarrollo local (aplica migración + crea el usuario en la BD D1 local de Miniflare):
 *   npm run seed:admin -- --local --email admin@amerandu.com --name "Admin Local" --password "TuPasswordSegura123"
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { hashPassword, validateEmail, validatePasswordStrength } from "../src/server/auth.ts";

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const val = argv[i + 1];
      if (val && !val.startsWith("--")) {
        out[key] = val;
        i++;
      } else {
        out[key] = "true";
      }
    }
  }
  return out;
}

function sqlQuote(str) {
  return `'${String(str).replace(/'/g, "''")}'`;
}

const args = parseArgs(process.argv.slice(2));
const email = (args.email || process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const name = (args.name || process.env.ADMIN_NAME || "Administrador Amerandú").trim();
const password = args.password || process.env.ADMIN_PASSWORD || "";
const role = args.role === "editor" ? "editor" : "admin";
const applyLocal = args.local === "true";

if (!validateEmail(email)) {
  console.error('Uso: npm run seed:admin -- [--local] --email admin@amerandu.com --name "Nombre" --password "TuClaveSegura"');
  console.error("Error: proporciona un --email válido.");
  process.exit(1);
}

const pwError = validatePasswordStrength(password);
if (pwError) {
  console.error(`Error de contraseña: ${pwError}`);
  process.exit(1);
}

const passwordHash = await hashPassword(password);
const sql =
  `INSERT INTO users (email, name, password_hash, role, is_active) ` +
  `VALUES (${sqlQuote(email)}, ${sqlQuote(name)}, ${sqlQuote(passwordHash)}, ${sqlQuote(role)}, 1) ` +
  `ON CONFLICT(email) DO UPDATE SET name = excluded.name, password_hash = excluded.password_hash, role = excluded.role, is_active = 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now');`;

if (applyLocal) {
  const d1Dir = resolve(".cloudflare/state/v3/d1/miniflare-D1DatabaseObject");
  if (!existsSync(d1Dir)) {
    console.error("No existe aún el estado local de D1 (.cloudflare/state/...). Inicia `npm run dev` o `npm run preview` una vez y vuelve a ejecutar este comando.");
    process.exit(1);
  }
  const sqliteFiles = readdirSync(d1Dir).filter((f) => f.endsWith(".sqlite"));
  if (sqliteFiles.length === 0) {
    console.error("No se encontró ningún archivo .sqlite en .cloudflare/state/v3/d1/miniflare-D1DatabaseObject/. Abre primero la app en `npm run dev` para inicializarla.");
    process.exit(1);
  }
  const { DatabaseSync } = await import("node:sqlite");
  const migrationSql = readFileSync(resolve("migrations/0001_initial.sql"), "utf-8");
  for (const file of sqliteFiles) {
    const dbPath = join(d1Dir, file);
    const db = new DatabaseSync(dbPath);
    db.exec(migrationSql);
    db.exec(sql);
    db.close();
  }
  console.log(`Usuario ${email} (${role}) creado/actualizado en ${sqliteFiles.length} base(s) D1 local(es).`);
} else {
  console.log(sql);
}
