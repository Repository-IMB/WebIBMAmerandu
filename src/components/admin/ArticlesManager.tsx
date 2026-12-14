import { useCallback, useMemo, useState } from "react";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  ExternalLink,
  Calendar,
  User,
  FileText,
} from "lucide-react";
import FeedbackBanner, { type FeedbackMessage } from "./FeedbackBanner";
import type { Article, Category } from "../../server/db";

interface Props {
  initialArticles: Article[];
  categories: Category[];
}

function formatDate(iso: string | null): string {
  if (!iso) return "Sin fecha";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return d && m && y ? `${d}/${m}/${y}` : iso;
}

export default function ArticlesManager({ initialArticles, categories }: Props) {
  const [articles, setArticles] = useState<Article[]>(initialArticles);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "published" | "draft">("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);
  const clearFeedback = useCallback(() => setFeedback(null), []);

  const stats = useMemo(() => {
    const published = articles.filter((a) => a.status === "published").length;
    return { total: articles.length, published, draft: articles.length - published };
  }, [articles]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter((a) => {
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      if (categoryFilter !== "all" && !a.categories.some((c) => String(c.id) === categoryFilter)) {
        return false;
      }
      if (q && !a.title.toLowerCase().includes(q) && !a.authorName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [articles, query, statusFilter, categoryFilter]);

  async function toggleStatus(article: Article) {
    setBusyId(article.id);
    setFeedback(null);
    const nextStatus = article.status === "published" ? "draft" : "published";
    try {
      const res = await fetch(`/api/admin/articles/${article.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: article.title,
          slug: article.slug,
          excerpt: article.excerpt,
          contentHtml: article.contentHtml,
          authorName: article.authorName,
          coverImageKey: article.coverImageKey,
          coverImageAlt: article.coverImageAlt,
          status: nextStatus,
          publishedAt: article.publishedAt,
          categoryIds: article.categories.map((c) => c.id),
        }),
      });
      const data = (await res.json()) as { success?: boolean; article?: Article; error?: string };
      if (!res.ok || !data.success || !data.article) {
        setFeedback({ type: "error", text: data.error || "No se pudo cambiar el estado del artículo." });
        return;
      }
      setArticles((prev) => prev.map((item) => (item.id === article.id ? data.article! : item)));
      setFeedback({
        type: "success",
        text:
          nextStatus === "published"
            ? `«${article.title}» publicado en el sitio.`
            : `«${article.title}» pasado a borrador.`,
      });
    } catch {
      setFeedback({ type: "error", text: "Error de conexión al actualizar el estado." });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(article: Article) {
    if (!window.confirm(`¿Seguro que deseas eliminar "${article.title}"? Esta acción no se puede deshacer.`)) {
      return;
    }
    setBusyId(article.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/articles/${article.id}`, { method: "DELETE" });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        setFeedback({ type: "error", text: data.error || "No se pudo eliminar el artículo." });
        return;
      }
      setArticles((prev) => prev.filter((item) => item.id !== article.id));
      setFeedback({ type: "success", text: `Artículo «${article.title}» eliminado correctamente.` });
    } catch {
      setFeedback({ type: "error", text: "Error de conexión al eliminar." });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <FeedbackBanner feedback={feedback} onDismiss={clearFeedback} />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-verde-dark">Artículos</h1>
          <p className="text-sm text-gray-600 mt-0.5">
            {stats.total} en total · {stats.published} publicados · {stats.draft} borradores
          </p>
        </div>

        <a
          href="/admin/articulos/nuevo"
          className="inline-flex items-center gap-2 rounded-full bg-verde-dark hover:bg-[#044930] px-5 py-2.5 text-sm font-semibold text-white transition-colors"
        >
          <Plus size={17} />
          Nuevo artículo
        </a>
      </div>

      {/* Filtros */}
      <div className="rounded-2xl bg-white p-4 shadow-xs border border-gray-200 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por título o autor..."
            className="w-full rounded-xl border border-gray-300 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-verde-dark"
          />
        </div>

        <select
          aria-label="Filtrar por estado"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as "all" | "published" | "draft")}
          className="rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-verde-dark"
        >
          <option value="all">Todos los estados</option>
          <option value="published">Publicados</option>
          <option value="draft">Borradores</option>
        </select>

        <select
          aria-label="Filtrar por categoría"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-verde-dark"
        >
          <option value="all">Todas las categorías</option>
          {categories.map((cat) => (
            <option key={cat.id} value={String(cat.id)}>
              {cat.name}
            </option>
          ))}
        </select>
      </div>

      {/* Lista */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white p-12 text-center border border-gray-200">
          <FileText size={36} className="mx-auto text-gray-300 mb-3" />
          <p className="font-semibold text-gray-700">
            {articles.length === 0
              ? "Todavía no hay artículos creados"
              : "No hay artículos que coincidan con los filtros"}
          </p>
          {articles.length === 0 && (
            <a
              href="/admin/articulos/nuevo"
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-verde-dark px-5 py-2.5 text-sm font-semibold text-white"
            >
              <Plus size={16} />
              Crear el primer artículo
            </a>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((article) => (
            <article
              key={article.id}
              className="rounded-2xl bg-white p-4 shadow-xs border border-gray-200 flex flex-col sm:flex-row gap-4 items-start sm:items-center"
            >
              {article.coverImageKey ? (
                <img
                  src={`/media/${article.coverImageKey}`}
                  alt=""
                  className="w-full sm:w-28 h-36 sm:h-20 object-cover rounded-xl shrink-0 border border-gray-100"
                />
              ) : (
                <div className="w-full sm:w-28 h-36 sm:h-20 rounded-xl bg-crema border border-verde-dark/15 flex items-center justify-center text-verde-dark/40 shrink-0">
                  <FileText size={24} />
                </div>
              )}

              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                      article.status === "published"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {article.status === "published" ? "Publicado" : "Borrador"}
                  </span>
                  {article.categories.map((cat) => (
                    <span
                      key={cat.id}
                      className="text-[11px] font-semibold uppercase tracking-wide bg-verde-dark/10 text-verde-dark px-2 py-0.5 rounded-md"
                    >
                      {cat.name}
                    </span>
                  ))}
                </div>

                <h2 className="text-base font-bold text-texto truncate">
                  <a href={`/admin/articulos/${article.id}`} className="hover:text-verde-dark">
                    {article.title}
                  </a>
                </h2>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                  <span className="inline-flex items-center gap-1">
                    <User size={13} />
                    {article.authorName}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar size={13} />
                    {formatDate(article.publishedAt)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                {article.status === "published" && (
                  <a
                    href={`/articulos/${article.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Ver artículo publicado"
                    className="p-2 rounded-lg text-gray-500 hover:text-verde-dark hover:bg-gray-100"
                  >
                    <ExternalLink size={17} />
                  </a>
                )}
                <button
                  type="button"
                  disabled={busyId === article.id}
                  onClick={() => void toggleStatus(article)}
                  title={article.status === "published" ? "Pasar a borrador" : "Publicar ahora"}
                  className="p-2 rounded-lg text-gray-500 hover:text-verde-dark hover:bg-gray-100 cursor-pointer disabled:opacity-40"
                >
                  {article.status === "published" ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
                <a
                  href={`/admin/articulos/${article.id}`}
                  title="Editar"
                  className="p-2 rounded-lg text-gray-600 hover:text-verde-dark hover:bg-gray-100"
                >
                  <Pencil size={17} />
                </a>
                <button
                  type="button"
                  disabled={busyId === article.id}
                  onClick={() => void handleDelete(article)}
                  title="Eliminar"
                  className="p-2 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 cursor-pointer disabled:opacity-40"
                >
                  <Trash2 size={17} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
