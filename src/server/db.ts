/**
 * Capa de acceso a datos sobre Cloudflare D1 (consultas parametrizadas).
 */
import { hashPassword, validateEmail, validatePasswordStrength } from "./auth.ts";
import { slugify, todayIsoDate } from "./slug.ts";

let schemaInitialized = false;

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('admin', 'editor')),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    slug TEXT NOT NULL UNIQUE COLLATE NOCASE,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS articles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE COLLATE NOCASE,
    title TEXT NOT NULL,
    excerpt TEXT NOT NULL,
    content_html TEXT NOT NULL,
    author_name TEXT NOT NULL,
    cover_image_key TEXT,
    cover_image_alt TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
    published_at TEXT,
    author_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS article_categories (
    article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
    category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    PRIMARY KEY (article_id, category_id)
  )`,
  `CREATE TABLE IF NOT EXISTS important_dates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_date TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    link_url TEXT,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_articles_status_published ON articles (status, published_at DESC, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_article_categories_category ON article_categories (category_id, article_id)`,
  `CREATE INDEX IF NOT EXISTS idx_important_dates_active_date ON important_dates (is_active, event_date ASC)`,
];

export async function ensureSchema(db: D1Database): Promise<void> {
  if (schemaInitialized) return;
  await db.batch(SCHEMA_STATEMENTS.map((sql) => db.prepare(sql)));
  schemaInitialized = true;
}

export async function ensureBootstrapAdmin(
  db: D1Database,
  envObj: Record<string, unknown>
): Promise<void> {
  await ensureSchema(db);
  const email = typeof envObj.ADMIN_BOOTSTRAP_EMAIL === "string" ? envObj.ADMIN_BOOTSTRAP_EMAIL.trim().toLowerCase() : "";
  const password = typeof envObj.ADMIN_BOOTSTRAP_PASSWORD === "string" ? envObj.ADMIN_BOOTSTRAP_PASSWORD : "";
  const name = typeof envObj.ADMIN_BOOTSTRAP_NAME === "string" && envObj.ADMIN_BOOTSTRAP_NAME.trim()
    ? envObj.ADMIN_BOOTSTRAP_NAME.trim()
    : "Administrador Amerandú";

  if (!email || !password || !validateEmail(email) || validatePasswordStrength(password)) {
    return;
  }

  const row = await db.prepare("SELECT COUNT(*) as total FROM users").first<{ total: number }>();
  if ((row?.total ?? 0) > 0) return;

  const passwordHash = await hashPassword(password);
  await db
    .prepare(
      "INSERT OR IGNORE INTO users (email, name, password_hash, role, is_active) VALUES (?, ?, ?, 'admin', 1)"
    )
    .bind(email, name, passwordHash)
    .run();
}

export interface UserRow {
  id: number;
  email: string;
  name: string;
  password_hash: string;
  role: "admin" | "editor";
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface PublicUser {
  id: number;
  email: string;
  name: string;
  role: "admin" | "editor";
  isActive: boolean;
  createdAt: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  articleCount?: number;
}

export interface Article {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  contentHtml: string;
  authorName: string;
  coverImageKey: string | null;
  coverImageAlt: string;
  status: "draft" | "published";
  publishedAt: string | null;
  authorUserId: number | null;
  createdAt: string;
  updatedAt: string;
  categories: Category[];
}

export interface ImportantDate {
  id: number;
  eventDate: string; // YYYY-MM-DD
  title: string;
  description: string;
  linkUrl: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface ArticleRow {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  content_html: string;
  author_name: string;
  cover_image_key: string | null;
  cover_image_alt: string;
  status: "draft" | "published";
  published_at: string | null;
  author_user_id: number | null;
  created_at: string;
  updated_at: string;
}

interface ImportantDateRow {
  id: number;
  event_date: string;
  title: string;
  description: string;
  link_url: string | null;
  is_active: number;
  created_at: string;
  updated_at: string;
}

function mapUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
  };
}

function mapDate(row: ImportantDateRow): ImportantDate {
  return {
    id: row.id,
    eventDate: row.event_date,
    title: row.title,
    description: row.description,
    linkUrl: row.link_url,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function attachCategories(db: D1Database, rows: ArticleRow[]): Promise<Article[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const placeholders = ids.map(() => "?").join(",");
  const { results } = await db
    .prepare(
      `SELECT ac.article_id, c.id, c.name, c.slug
       FROM article_categories ac
       INNER JOIN categories c ON c.id = ac.category_id
       WHERE ac.article_id IN (${placeholders})
       ORDER BY c.name COLLATE NOCASE ASC`
    )
    .bind(...ids)
    .all<{ article_id: number; id: number; name: string; slug: string }>();

  const map = new Map<number, Category[]>();
  for (const row of results) {
    const list = map.get(row.article_id) ?? [];
    list.push({ id: row.id, name: row.name, slug: row.slug });
    map.set(row.article_id, list);
  }

  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    excerpt: r.excerpt,
    contentHtml: r.content_html,
    authorName: r.author_name,
    coverImageKey: r.cover_image_key,
    coverImageAlt: r.cover_image_alt,
    status: r.status,
    publishedAt: r.published_at,
    authorUserId: r.author_user_id,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    categories: map.get(r.id) ?? [],
  }));
}

/* ========================= USERS ========================= */

export async function getUserByEmail(db: D1Database, email: string): Promise<UserRow | null> {
  return db
    .prepare("SELECT * FROM users WHERE email = ? LIMIT 1")
    .bind(email.trim().toLowerCase())
    .first<UserRow>();
}

export async function getUserById(db: D1Database, id: number): Promise<UserRow | null> {
  return db.prepare("SELECT * FROM users WHERE id = ? LIMIT 1").bind(id).first<UserRow>();
}

export async function listUsers(db: D1Database): Promise<PublicUser[]> {
  const { results } = await db
    .prepare("SELECT * FROM users ORDER BY created_at ASC")
    .all<UserRow>();
  return results.map(mapUser);
}

export async function countActiveAdmins(db: D1Database): Promise<number> {
  const row = await db
    .prepare("SELECT COUNT(*) as total FROM users WHERE role = 'admin' AND is_active = 1")
    .first<{ total: number }>();
  return row?.total ?? 0;
}

export async function createUser(
  db: D1Database,
  input: { email: string; name: string; passwordHash: string; role: "admin" | "editor" }
): Promise<PublicUser> {
  const row = await db
    .prepare(
      `INSERT INTO users (email, name, password_hash, role, is_active)
       VALUES (?, ?, ?, ?, 1)
       RETURNING *`
    )
    .bind(input.email.trim().toLowerCase(), input.name.trim(), input.passwordHash, input.role)
    .first<UserRow>();
  if (!row) throw new Error("Failed to create user");
  return mapUser(row);
}

export async function updateUser(
  db: D1Database,
  id: number,
  input: { name?: string; role?: "admin" | "editor"; isActive?: boolean }
): Promise<PublicUser | null> {
  const existing = await getUserById(db, id);
  if (!existing) return null;
  const row = await db
    .prepare(
      `UPDATE users
       SET name = ?, role = ?, is_active = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ?
       RETURNING *`
    )
    .bind(
      input.name !== undefined ? input.name.trim() : existing.name,
      input.role !== undefined ? input.role : existing.role,
      input.isActive !== undefined ? (input.isActive ? 1 : 0) : existing.is_active,
      id
    )
    .first<UserRow>();
  return row ? mapUser(row) : null;
}

export async function updateUserPassword(db: D1Database, id: number, passwordHash: string): Promise<void> {
  await db
    .prepare(
      `UPDATE users
       SET password_hash = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ?`
    )
    .bind(passwordHash, id)
    .run();
}

export async function deleteUser(db: D1Database, id: number): Promise<boolean> {
  const res = await db.prepare("DELETE FROM users WHERE id = ?").bind(id).run();
  return (res.meta.changes ?? 0) > 0;
}

/* ========================= CATEGORIES ========================= */

export async function listCategories(db: D1Database, onlyPublishedCounts = false): Promise<Category[]> {
  try {
    const query = onlyPublishedCounts
      ? `SELECT c.id, c.name, c.slug, COUNT(a.id) as article_count
         FROM categories c
         LEFT JOIN article_categories ac ON ac.category_id = c.id
         LEFT JOIN articles a ON a.id = ac.article_id AND a.status = 'published'
         GROUP BY c.id
         HAVING article_count > 0
         ORDER BY c.name COLLATE NOCASE ASC`
      : `SELECT c.id, c.name, c.slug, COUNT(ac.article_id) as article_count
         FROM categories c
         LEFT JOIN article_categories ac ON ac.category_id = c.id
         GROUP BY c.id
         ORDER BY c.name COLLATE NOCASE ASC`;
    const { results } = await db
      .prepare(query)
      .all<{ id: number; name: string; slug: string; article_count: number }>();
    return results.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      articleCount: Number(r.article_count ?? 0),
    }));
  } catch {
    return [];
  }
}

export async function createCategory(db: D1Database, name: string): Promise<Category> {
  const trimmed = name.trim();
  const baseSlug = slugify(trimmed, 60);
  let slug = baseSlug;
  let suffix = 2;
  while (await db.prepare("SELECT 1 FROM categories WHERE slug = ? LIMIT 1").bind(slug).first()) {
    slug = `${baseSlug}-${suffix++}`;
  }
  const row = await db
    .prepare("INSERT INTO categories (name, slug) VALUES (?, ?) RETURNING id, name, slug")
    .bind(trimmed, slug)
    .first<{ id: number; name: string; slug: string }>();
  if (!row) throw new Error("Failed to create category");
  return { ...row, articleCount: 0 };
}

export async function updateCategory(db: D1Database, id: number, name: string): Promise<Category | null> {
  const trimmed = name.trim();
  const baseSlug = slugify(trimmed, 60);
  let slug = baseSlug;
  let suffix = 2;
  while (
    await db
      .prepare("SELECT 1 FROM categories WHERE slug = ? AND id != ? LIMIT 1")
      .bind(slug, id)
      .first()
  ) {
    slug = `${baseSlug}-${suffix++}`;
  }
  const row = await db
    .prepare("UPDATE categories SET name = ?, slug = ? WHERE id = ? RETURNING id, name, slug")
    .bind(trimmed, slug, id)
    .first<{ id: number; name: string; slug: string }>();
  return row ? { ...row } : null;
}

export async function deleteCategory(db: D1Database, id: number): Promise<boolean> {
  const res = await db.prepare("DELETE FROM categories WHERE id = ?").bind(id).run();
  return (res.meta.changes ?? 0) > 0;
}

/* ========================= ARTICLES ========================= */

export async function ensureUniqueArticleSlug(
  db: D1Database,
  rawSlug: string,
  excludeId?: number
): Promise<string> {
  const base = slugify(rawSlug, 90);
  let candidate = base;
  let suffix = 2;
  while (true) {
    const existing = excludeId
      ? await db
          .prepare("SELECT 1 FROM articles WHERE slug = ? AND id != ? LIMIT 1")
          .bind(candidate, excludeId)
          .first()
      : await db.prepare("SELECT 1 FROM articles WHERE slug = ? LIMIT 1").bind(candidate).first();
    if (!existing) return candidate;
    candidate = `${base}-${suffix++}`;
  }
}

export async function listRecentPublishedArticles(db: D1Database, limit = 3): Promise<Article[]> {
  try {
    const { results } = await db
      .prepare(
        `SELECT * FROM articles
         WHERE status = 'published'
         ORDER BY COALESCE(published_at, created_at) DESC, id DESC
         LIMIT ?`
      )
      .bind(limit)
      .all<ArticleRow>();
    return attachCategories(db, results);
  } catch {
    return [];
  }
}

export async function listPublishedArticles(
  db: D1Database,
  opts: { categorySlug?: string; query?: string; page?: number; pageSize?: number } = {}
): Promise<{ articles: Article[]; total: number; page: number; pageSize: number; totalPages: number }> {
  const pageSize = Math.min(Math.max(opts.pageSize ?? 9, 1), 30);
  const page = Math.max(opts.page ?? 1, 1);
  const offset = (page - 1) * pageSize;

  try {
    const where: string[] = ["a.status = 'published'"];
    const params: unknown[] = [];

    if (opts.categorySlug) {
      where.push(
        `EXISTS (
          SELECT 1 FROM article_categories ac
          INNER JOIN categories c ON c.id = ac.category_id
          WHERE ac.article_id = a.id AND c.slug = ?
        )`
      );
      params.push(opts.categorySlug.trim().toLowerCase());
    }

    if (opts.query && opts.query.trim()) {
      const pattern = `%${opts.query.trim()}%`;
      where.push("(a.title LIKE ? OR a.excerpt LIKE ? OR a.author_name LIKE ?)");
      params.push(pattern, pattern, pattern);
    }

    const whereSql = where.join(" AND ");
    const countRow = await db
      .prepare(`SELECT COUNT(*) as total FROM articles a WHERE ${whereSql}`)
      .bind(...params)
      .first<{ total: number }>();
    const total = Number(countRow?.total ?? 0);

    const { results } = await db
      .prepare(
        `SELECT a.* FROM articles a
         WHERE ${whereSql}
         ORDER BY COALESCE(a.published_at, a.created_at) DESC, a.id DESC
         LIMIT ? OFFSET ?`
      )
      .bind(...params, pageSize, offset)
      .all<ArticleRow>();

    const articles = await attachCategories(db, results);
    return {
      articles,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  } catch {
    return { articles: [], total: 0, page: 1, pageSize, totalPages: 1 };
  }
}

export async function getPublishedArticleBySlug(db: D1Database, slug: string): Promise<Article | null> {
  try {
    const row = await db
      .prepare("SELECT * FROM articles WHERE slug = ? AND status = 'published' LIMIT 1")
      .bind(slug.trim().toLowerCase())
      .first<ArticleRow>();
    if (!row) return null;
    const [article] = await attachCategories(db, [row]);
    return article ?? null;
  } catch {
    return null;
  }
}

export async function getRelatedArticles(
  db: D1Database,
  articleId: number,
  categoryIds: number[],
  limit = 3
): Promise<Article[]> {
  try {
    if (categoryIds.length > 0) {
      const placeholders = categoryIds.map(() => "?").join(",");
      const { results } = await db
        .prepare(
          `SELECT DISTINCT a.* FROM articles a
           INNER JOIN article_categories ac ON ac.article_id = a.id
           WHERE a.status = 'published' AND a.id != ? AND ac.category_id IN (${placeholders})
           ORDER BY COALESCE(a.published_at, a.created_at) DESC, a.id DESC
           LIMIT ?`
        )
        .bind(articleId, ...categoryIds, limit)
        .all<ArticleRow>();
      if (results.length > 0) {
        return attachCategories(db, results);
      }
    }
    const { results } = await db
      .prepare(
        `SELECT * FROM articles
         WHERE status = 'published' AND id != ?
         ORDER BY COALESCE(published_at, created_at) DESC, id DESC
         LIMIT ?`
      )
      .bind(articleId, limit)
      .all<ArticleRow>();
    return attachCategories(db, results);
  } catch {
    return [];
  }
}

export async function listAdminArticles(
  db: D1Database,
  opts: { status?: string; categoryId?: number; query?: string } = {}
): Promise<Article[]> {
  const where: string[] = [];
  const params: unknown[] = [];

  if (opts.status === "draft" || opts.status === "published") {
    where.push("a.status = ?");
    params.push(opts.status);
  }
  if (opts.categoryId && Number.isInteger(opts.categoryId)) {
    where.push("EXISTS (SELECT 1 FROM article_categories ac WHERE ac.article_id = a.id AND ac.category_id = ?)");
    params.push(opts.categoryId);
  }
  if (opts.query && opts.query.trim()) {
    const pattern = `%${opts.query.trim()}%`;
    where.push("(a.title LIKE ? OR a.author_name LIKE ?)");
    params.push(pattern, pattern);
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const { results } = await db
    .prepare(
      `SELECT a.* FROM articles a
       ${whereSql}
       ORDER BY COALESCE(a.published_at, a.created_at) DESC, a.id DESC
       LIMIT 200`
    )
    .bind(...params)
    .all<ArticleRow>();

  return attachCategories(db, results);
}

export async function getArticleById(db: D1Database, id: number): Promise<Article | null> {
  const row = await db.prepare("SELECT * FROM articles WHERE id = ? LIMIT 1").bind(id).first<ArticleRow>();
  if (!row) return null;
  const [article] = await attachCategories(db, [row]);
  return article ?? null;
}

export interface ArticleInput {
  slug: string;
  title: string;
  excerpt: string;
  contentHtml: string;
  authorName: string;
  coverImageKey: string | null;
  coverImageAlt: string;
  status: "draft" | "published";
  publishedAt: string | null;
  categoryIds: number[];
  authorUserId: number | null;
}

async function syncArticleCategories(db: D1Database, articleId: number, categoryIds: number[]): Promise<void> {
  const uniqueIds = [...new Set(categoryIds.filter((id) => Number.isInteger(id) && id > 0))];
  const statements: D1PreparedStatement[] = [
    db.prepare("DELETE FROM article_categories WHERE article_id = ?").bind(articleId),
  ];
  for (const catId of uniqueIds) {
    statements.push(
      db.prepare("INSERT OR IGNORE INTO article_categories (article_id, category_id) VALUES (?, ?)").bind(articleId, catId)
    );
  }
  await db.batch(statements);
}

export async function createArticle(db: D1Database, input: ArticleInput): Promise<Article> {
  const uniqueSlug = await ensureUniqueArticleSlug(db, input.slug || input.title);
  const publishedAt = input.publishedAt || (input.status === "published" ? todayIsoDate() : null);

  const row = await db
    .prepare(
      `INSERT INTO articles (
         slug, title, excerpt, content_html, author_name,
         cover_image_key, cover_image_alt, status, published_at, author_user_id
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING *`
    )
    .bind(
      uniqueSlug,
      input.title,
      input.excerpt,
      input.contentHtml,
      input.authorName,
      input.coverImageKey,
      input.coverImageAlt,
      input.status,
      publishedAt,
      input.authorUserId
    )
    .first<ArticleRow>();

  if (!row) throw new Error("Failed to create article");
  await syncArticleCategories(db, row.id, input.categoryIds);
  const [article] = await attachCategories(db, [row]);
  return article;
}

export async function updateArticle(
  db: D1Database,
  id: number,
  input: Omit<ArticleInput, "authorUserId">
): Promise<Article | null> {
  const existing = await db.prepare("SELECT * FROM articles WHERE id = ? LIMIT 1").bind(id).first<ArticleRow>();
  if (!existing) return null;

  const uniqueSlug = await ensureUniqueArticleSlug(db, input.slug || input.title, id);
  const publishedAt =
    input.publishedAt ||
    existing.published_at ||
    (input.status === "published" ? todayIsoDate() : null);

  const row = await db
    .prepare(
      `UPDATE articles
       SET slug = ?, title = ?, excerpt = ?, content_html = ?, author_name = ?,
           cover_image_key = ?, cover_image_alt = ?, status = ?, published_at = ?,
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ?
       RETURNING *`
    )
    .bind(
      uniqueSlug,
      input.title,
      input.excerpt,
      input.contentHtml,
      input.authorName,
      input.coverImageKey,
      input.coverImageAlt,
      input.status,
      publishedAt,
      id
    )
    .first<ArticleRow>();

  if (!row) return null;
  await syncArticleCategories(db, id, input.categoryIds);
  const [article] = await attachCategories(db, [row]);
  return article;
}

export async function deleteArticle(db: D1Database, id: number): Promise<boolean> {
  const res = await db.prepare("DELETE FROM articles WHERE id = ?").bind(id).run();
  return (res.meta.changes ?? 0) > 0;
}

/* ========================= IMPORTANT DATES ========================= */

export async function listPublicImportantDates(
  db: D1Database,
  opts: { limit?: number; onlyUpcoming?: boolean } = {}
): Promise<ImportantDate[]> {
  try {
    const today = todayIsoDate();
    if (opts.onlyUpcoming) {
      const { results } = await db
        .prepare(
          `SELECT * FROM important_dates
           WHERE is_active = 1 AND event_date >= ?
           ORDER BY event_date ASC, id ASC
           LIMIT ?`
        )
        .bind(today, opts.limit ?? 50)
        .all<ImportantDateRow>();
      if (results.length > 0) return results.map(mapDate);
      // Si no hay fechas futuras, devolver las más recientes activas para no dejar vacío el bloque
      const fallback = await db
        .prepare(
          `SELECT * FROM important_dates
           WHERE is_active = 1
           ORDER BY event_date DESC, id DESC
           LIMIT ?`
        )
        .bind(opts.limit ?? 4)
        .all<ImportantDateRow>();
      return fallback.results.map(mapDate);
    }

    const { results } = await db
      .prepare(
        `SELECT * FROM important_dates
         WHERE is_active = 1
         ORDER BY event_date ASC, id ASC
         LIMIT ?`
      )
      .bind(opts.limit ?? 100)
      .all<ImportantDateRow>();
    return results.map(mapDate);
  } catch {
    return [];
  }
}

export async function listAdminImportantDates(db: D1Database): Promise<ImportantDate[]> {
  const { results } = await db
    .prepare("SELECT * FROM important_dates ORDER BY event_date DESC, id DESC")
    .all<ImportantDateRow>();
  return results.map(mapDate);
}

export async function getImportantDateById(db: D1Database, id: number): Promise<ImportantDate | null> {
  const row = await db
    .prepare("SELECT * FROM important_dates WHERE id = ? LIMIT 1")
    .bind(id)
    .first<ImportantDateRow>();
  return row ? mapDate(row) : null;
}

export interface ImportantDateInput {
  eventDate: string;
  title: string;
  description: string;
  linkUrl: string | null;
  isActive: boolean;
}

export async function createImportantDate(
  db: D1Database,
  input: ImportantDateInput
): Promise<ImportantDate> {
  const row = await db
    .prepare(
      `INSERT INTO important_dates (event_date, title, description, link_url, is_active)
       VALUES (?, ?, ?, ?, ?)
       RETURNING *`
    )
    .bind(
      input.eventDate,
      input.title,
      input.description,
      input.linkUrl,
      input.isActive ? 1 : 0
    )
    .first<ImportantDateRow>();
  if (!row) throw new Error("Failed to create important date");
  return mapDate(row);
}

export async function updateImportantDate(
  db: D1Database,
  id: number,
  input: ImportantDateInput
): Promise<ImportantDate | null> {
  const row = await db
    .prepare(
      `UPDATE important_dates
       SET event_date = ?, title = ?, description = ?, link_url = ?, is_active = ?,
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ?
       RETURNING *`
    )
    .bind(
      input.eventDate,
      input.title,
      input.description,
      input.linkUrl,
      input.isActive ? 1 : 0,
      id
    )
    .first<ImportantDateRow>();
  return row ? mapDate(row) : null;
}

export async function deleteImportantDate(db: D1Database, id: number): Promise<boolean> {
  const res = await db.prepare("DELETE FROM important_dates WHERE id = ?").bind(id).run();
  return (res.meta.changes ?? 0) > 0;
}
