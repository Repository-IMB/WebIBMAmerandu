import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Save,
  Send,
  ArrowLeft,
  Upload,
  Trash2,
  Plus,
  Loader2,
  ExternalLink,
  Eye,
  Pencil,
  Clock,
  User,
  Calendar,
  ArrowRight,
  BookOpen,
} from "lucide-react";
import RichTextEditor from "./RichTextEditor";
import FeedbackBanner, { type FeedbackMessage } from "./FeedbackBanner";
import type { Article, Category } from "../../server/db";
import { sanitizeArticleHtml } from "../../server/sanitize";
import { formatLongDate, formatShortDate } from "../../server/slug";

interface Props {
  mode: "create" | "edit";
  initialArticle?: Article;
  initialCategories: Category[];
  defaultAuthor: string;
}

function clientSlugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

export default function ArticleEditor({
  mode,
  initialArticle,
  initialCategories,
  defaultAuthor,
}: Props) {
  const [activeTab, setActiveTab] = useState<"edit" | "preview">("edit");
  const [title, setTitle] = useState(initialArticle?.title ?? "");
  const [slug, setSlug] = useState(initialArticle?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(mode === "edit");
  const [authorName, setAuthorName] = useState(initialArticle?.authorName ?? defaultAuthor);
  const [publishedAt, setPublishedAt] = useState(
    initialArticle?.publishedAt?.slice(0, 10) ?? new Date().toISOString().slice(0, 10)
  );
  const [excerpt, setExcerpt] = useState(initialArticle?.excerpt ?? "");
  const [contentHtml, setContentHtml] = useState(initialArticle?.contentHtml ?? "");
  const [coverImageKey, setCoverImageKey] = useState<string | null>(
    initialArticle?.coverImageKey ?? null
  );
  const [coverImageAlt, setCoverImageAlt] = useState(initialArticle?.coverImageAlt ?? "");
  const [status, setStatus] = useState<"draft" | "published">(initialArticle?.status ?? "draft");

  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<number[]>(
    initialArticle?.categories.map((c) => c.id) ?? []
  );
  const [newCategoryName, setNewCategoryName] = useState("");
  const [addingCategory, setAddingCategory] = useState(false);

  const [uploadingCover, setUploadingCover] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);

  const coverInputRef = useRef<HTMLInputElement>(null);
  const clearFeedback = useCallback(() => setFeedback(null), []);

  // Mostrar mensaje tras redirigir al crear un artículo nuevo
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const createdState = params.get("created");
    if (createdState === "published") {
      setFeedback({
        type: "success",
        text: "¡Artículo creado y publicado! Ya es visible en la sección Artículos.",
      });
    } else if (createdState === "draft" || params.get("saved") === "1") {
      setFeedback({
        type: "success",
        text: "Artículo creado y guardado como borrador correctamente.",
      });
    }
    if (createdState || params.has("saved")) {
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  const selectedCategories = useMemo(
    () => categories.filter((c) => selectedCategoryIds.includes(c.id)),
    [categories, selectedCategoryIds]
  );

  const previewHtml = useMemo(() => sanitizeArticleHtml(contentHtml), [contentHtml]);
  const shortDate = formatShortDate(publishedAt);
  const longDate = formatLongDate(publishedAt);

  function handleTitleChange(val: string) {
    setTitle(val);
    if (!slugTouched) {
      setSlug(clientSlugify(val));
    }
  }

  function toggleCategory(id: number) {
    setSelectedCategoryIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleQuickAddCategory() {
    const trimmed = newCategoryName.trim();
    if (trimmed.length < 2) return;
    setAddingCategory(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = (await res.json()) as { success?: boolean; category?: Category; error?: string };
      if (!res.ok || !data.success || !data.category) {
        setFeedback({ type: "error", text: data.error || "No se pudo crear la categoría." });
        return;
      }
      setCategories((prev) => [...prev, data.category!].sort((a, b) => a.name.localeCompare(b.name)));
      setSelectedCategoryIds((prev) => [...prev, data.category!.id]);
      setNewCategoryName("");
      setFeedback({
        type: "success",
        text: `Categoría «${data.category.name}» creada y asignada al artículo.`,
      });
    } catch {
      setFeedback({ type: "error", text: "Error de conexión al crear la categoría." });
    } finally {
      setAddingCategory(false);
    }
  }

  async function handleCoverUpload(file: File) {
    setUploadingCover(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/admin/upload", { method: "POST", body: formData });
      const data = (await res.json()) as {
        success?: boolean;
        key?: string;
        error?: string;
      };
      if (!res.ok || !data.success || !data.key) {
        setFeedback({ type: "error", text: data.error || "No se pudo subir la imagen de portada." });
        return;
      }
      setCoverImageKey(data.key);
      setFeedback({ type: "success", text: "Imagen de portada subida correctamente." });
    } catch {
      setFeedback({ type: "error", text: "Error de red al subir la imagen." });
    } finally {
      setUploadingCover(false);
      if (coverInputRef.current) coverInputRef.current.value = "";
    }
  }

  async function handleSave(targetStatus: "draft" | "published") {
    setSaving(true);
    setFeedback(null);

    const payload = {
      title,
      slug,
      excerpt,
      contentHtml,
      authorName,
      coverImageKey,
      coverImageAlt,
      status: targetStatus,
      publishedAt,
      categoryIds: selectedCategoryIds,
    };

    try {
      const url =
        mode === "create"
          ? "/api/admin/articles"
          : `/api/admin/articles/${initialArticle!.id}`;
      const method = mode === "create" ? "POST" : "PUT";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        success?: boolean;
        article?: Article;
        error?: string;
      };

      if (!res.ok || !data.success || !data.article) {
        setFeedback({ type: "error", text: data.error || "No se pudo guardar el artículo." });
        setSaving(false);
        return;
      }

      setStatus(data.article.status);
      setSlug(data.article.slug);

      if (mode === "create") {
        window.location.href = `/admin/articulos/${data.article.id}?created=${targetStatus}`;
        return;
      }

      setFeedback({
        type: "success",
        text:
          targetStatus === "published"
            ? "¡Cambios guardados! El artículo está publicado en el sitio."
            : "Borrador guardado correctamente.",
      });
    } catch {
      setFeedback({ type: "error", text: "Error de conexión al guardar." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <FeedbackBanner feedback={feedback} onDismiss={clearFeedback} />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <a
            href="/admin"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-verde-dark"
          >
            <ArrowLeft size={16} />
            Volver a Artículos
          </a>
          <span className="text-gray-300">|</span>
          <h1 className="text-2xl font-bold text-verde-dark">
            {mode === "create" ? "Nuevo artículo" : "Editar artículo"}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Selector Editar / Vista previa */}
          <div
            className="inline-flex rounded-full bg-white p-1 border border-gray-300"
            role="tablist"
            aria-label="Modo del editor"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "edit"}
              onClick={() => setActiveTab("edit")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "edit"
                  ? "bg-verde-dark text-white"
                  : "text-gray-600 hover:text-verde-dark"
              }`}
            >
              <Pencil size={13} />
              Editar
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "preview"}
              onClick={() => setActiveTab("preview")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "preview"
                  ? "bg-verde-dark text-white"
                  : "text-gray-600 hover:text-verde-dark"
              }`}
            >
              <Eye size={14} />
              Vista previa
            </button>
          </div>

          {mode === "edit" && status === "published" && slug && (
            <a
              href={`/articulos/${slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-verde-dark/30 bg-white px-4 py-2 text-sm font-semibold text-verde-dark hover:bg-verde-dark/5"
            >
              <ExternalLink size={15} />
              Ver publicado
            </a>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave("draft")}
            className="inline-flex items-center gap-2 rounded-full border border-gray-300 bg-white hover:bg-gray-50 px-5 py-2.5 text-sm font-semibold text-gray-700 disabled:opacity-60 cursor-pointer"
          >
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            Guardar borrador
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave("published")}
            className="inline-flex items-center gap-2 rounded-full bg-verde-dark hover:bg-[#044930] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
          >
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
            {status === "published" ? "Actualizar publicación" : "Publicar artículo"}
          </button>
        </div>
      </div>

      {/* MODO VISTA PREVIA EN VIVO */}
      {activeTab === "preview" && (
        <div className="space-y-8">
          <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs sm:text-sm text-amber-900 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Vista previa en vivo:</strong> así se verá tu artículo antes de guardarlo o publicarlo.
            </span>
            <button
              type="button"
              onClick={() => setActiveTab("edit")}
              className="font-bold text-verde-dark hover:underline cursor-pointer"
            >
              ← Volver a editar
            </button>
          </div>

          {/* 1. Vista previa de la tarjeta */}
          <section className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-widest text-gray-500">
              1. Tarjeta en el listado (/articulos y portada)
            </h2>
            <div className="max-w-sm">
              <article className="flex flex-col bg-white rounded-[22px] border border-verde-dark/12 shadow-xs overflow-hidden">
                <div className="aspect-16/10 overflow-hidden bg-crema">
                  {coverImageKey ? (
                    <img
                      src={`/media/${coverImageKey}`}
                      alt={coverImageAlt || title || "Portada"}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-linear-to-br from-[#FFF5DD] to-[#CEF3E7] text-verde-dark/45">
                      <BookOpen size={34} strokeWidth={1.5} />
                      <span className="text-xs font-semibold uppercase tracking-widest">Amerandú</span>
                    </div>
                  )}
                </div>
                <div className="p-6 flex flex-col">
                  {selectedCategories.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-3">
                      {selectedCategories.map((cat) => (
                        <span
                          key={cat.id}
                          className="inline-block rounded-md bg-verde-dark text-white text-[11px] font-bold uppercase tracking-wider px-2.5 py-1"
                        >
                          {cat.name}
                        </span>
                      ))}
                    </div>
                  )}
                  <h3 className="text-xl font-bold text-verde-dark leading-snug mb-3">
                    {title || "Título del artículo"}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-texto/65 mb-3.5">
                    <span className="inline-flex items-center gap-1.5">
                      <User size={14} className="text-verde-medio" />
                      {authorName || "Autor"}
                    </span>
                    {shortDate && (
                      <span className="inline-flex items-center gap-1.5">
                        <Clock size={14} className="text-verde-medio" />
                        {shortDate}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-texto/80 leading-relaxed line-clamp-3 mb-5">
                    {excerpt || "Aquí aparecerá tu introducción breve (máximo 3 renglones)."}
                  </p>
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-verde-dark">
                    Leer artículo <ArrowRight size={15} />
                  </span>
                </div>
              </article>
            </div>
          </section>

          {/* 2. Vista previa del artículo completo */}
          <section className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-widest text-gray-500">
              2. Página de lectura completa (/articulos/{slug || "tu-articulo"})
            </h2>
            <div className="rounded-[28px] bg-crema border border-verde-dark/15 p-6 sm:p-10 lg:p-12 shadow-sm">
              <article className="max-w-3xl mx-auto">
                {selectedCategories.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-4">
                    {selectedCategories.map((cat) => (
                      <span
                        key={cat.id}
                        className="inline-block rounded-md bg-verde-dark text-white text-xs font-bold uppercase tracking-wider px-3 py-1"
                      >
                        {cat.name}
                      </span>
                    ))}
                  </div>
                )}

                <h1 className="text-3xl sm:text-4xl font-bold text-verde-dark leading-tight mb-4">
                  {title || "Título del artículo"}
                </h1>

                <p className="text-lg text-texto/80 leading-relaxed mb-6">
                  {excerpt || "Introducción breve del artículo."}
                </p>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pb-6 mb-8 border-b border-verde-dark/15 text-sm font-medium text-texto/70">
                  <span className="inline-flex items-center gap-2">
                    <User size={16} className="text-verde-medio" />
                    <span>
                      Por <strong className="text-texto">{authorName || "Autor"}</strong>
                    </span>
                  </span>
                  {longDate && (
                    <span className="inline-flex items-center gap-2">
                      <Calendar size={16} className="text-verde-medio" />
                      <span>{longDate}</span>
                    </span>
                  )}
                </div>

                {coverImageKey && (
                  <figure className="mb-10">
                    <img
                      src={`/media/${coverImageKey}`}
                      alt={coverImageAlt || title || "Portada"}
                      className="w-full rounded-[22px] border border-verde-dark/10 shadow-sm object-cover max-h-[460px]"
                    />
                    {coverImageAlt && (
                      <figcaption className="mt-2.5 text-center text-xs text-texto/60">
                        {coverImageAlt}
                      </figcaption>
                    )}
                  </figure>
                )}

                {previewHtml ? (
                  <div
                    className="article-prose text-base sm:text-[17px] text-texto/90"
                    dangerouslySetInnerHTML={{ __html: previewHtml }}
                  />
                ) : (
                  <p className="text-sm italic text-gray-400">
                    Todavía no has escrito contenido en el cuerpo del artículo.
                  </p>
                )}
              </article>
            </div>
          </section>
        </div>
      )}

      {/* MODO EDICIÓN (oculto con hidden en lugar de desmontar para preservar estado de TipTap) */}
      <div className={activeTab === "edit" ? "grid grid-cols-1 lg:grid-cols-3 gap-6" : "hidden"}>
        {/* Columna principal */}
        <div className="lg:col-span-2 space-y-5">
          <div className="rounded-2xl bg-white p-5 shadow-xs border border-gray-200 space-y-4">
            <div>
              <label htmlFor="art-title" className="block text-sm font-semibold text-texto mb-1.5">
                Título del artículo *
              </label>
              <input
                id="art-title"
                type="text"
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="Ej. Lecturas contemporáneas del Río de la Plata"
                maxLength={200}
                className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-base font-medium focus:outline-none focus:ring-2 focus:ring-verde-dark"
              />
            </div>

            <div>
              <label htmlFor="art-slug" className="block text-xs font-semibold text-gray-600 mb-1">
                URL amigable (slug)
              </label>
              <div className="flex items-center rounded-xl border border-gray-300 bg-gray-50 overflow-hidden">
                <span className="px-3 text-xs text-gray-500 select-none">/articulos/</span>
                <input
                  id="art-slug"
                  type="text"
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(e.target.value);
                  }}
                  placeholder="se-genera-automaticamente"
                  className="flex-1 bg-white px-3 py-2 text-xs text-gray-800 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="art-excerpt" className="block text-sm font-semibold text-texto">
                  Breve descripción o introducción *
                </label>
                <span className={`text-xs ${excerpt.length > 260 ? "text-amber-600 font-semibold" : "text-gray-400"}`}>
                  {excerpt.length}/350
                </span>
              </div>
              <textarea
                id="art-excerpt"
                rows={3}
                maxLength={350}
                value={excerpt}
                onChange={(e) => setExcerpt(e.target.value)}
                placeholder="Resumen breve de máximo 3 renglones que aparecerá en la tarjeta del listado..."
                className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-verde-dark"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-semibold text-texto">
              Contenido completo del artículo *
            </label>
            <RichTextEditor initialHtml={contentHtml} onChange={setContentHtml} />
          </div>
        </div>

        {/* Columna lateral */}
        <div className="space-y-5">
          {/* Metadatos */}
          <div className="rounded-2xl bg-white p-5 shadow-xs border border-gray-200 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-verde-dark uppercase tracking-wide">
                Publicación
              </h2>
              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                  status === "published"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {status === "published" ? "Publicado" : "Borrador"}
              </span>
            </div>

            <div>
              <label htmlFor="art-author" className="block text-xs font-semibold text-gray-600 mb-1">
                Autor / Colaborador *
              </label>
              <input
                id="art-author"
                type="text"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                maxLength={120}
                placeholder="Nombre del autor"
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-verde-dark"
              />
            </div>

            <div>
              <label htmlFor="art-date" className="block text-xs font-semibold text-gray-600 mb-1">
                Fecha de publicación
              </label>
              <input
                id="art-date"
                type="date"
                value={publishedAt}
                onChange={(e) => setPublishedAt(e.target.value)}
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-verde-dark"
              />
            </div>
          </div>

          {/* Imagen de portada */}
          <div className="rounded-2xl bg-white p-5 shadow-xs border border-gray-200 space-y-3">
            <h2 className="text-sm font-bold text-verde-dark uppercase tracking-wide">
              Imagen de portada
            </h2>

            {coverImageKey ? (
              <div className="space-y-3">
                <img
                  src={`/media/${coverImageKey}`}
                  alt={coverImageAlt || title || "Vista previa de portada"}
                  className="w-full aspect-16/10 object-cover rounded-xl border border-gray-200"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={uploadingCover}
                    onClick={() => coverInputRef.current?.click()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 px-3 py-2 text-xs font-semibold text-gray-700 cursor-pointer"
                  >
                    <Upload size={14} />
                    Cambiar imagen
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCoverImageKey(null);
                      setFeedback({ type: "success", text: "Imagen de portada quitada (recuerda guardar los cambios)." });
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 px-3 py-2 text-xs font-semibold text-red-700 cursor-pointer"
                  >
                    <Trash2 size={14} />
                    Quitar
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={uploadingCover}
                onClick={() => coverInputRef.current?.click()}
                className="w-full rounded-xl border-2 border-dashed border-gray-300 hover:border-verde-dark bg-gray-50 hover:bg-verde-dark/5 p-6 text-center transition-colors cursor-pointer"
              >
                {uploadingCover ? (
                  <Loader2 size={24} className="animate-spin mx-auto text-verde-dark mb-2" />
                ) : (
                  <Upload size={24} className="mx-auto text-gray-400 mb-2" />
                )}
                <p className="text-sm font-semibold text-gray-700">
                  {uploadingCover ? "Subiendo imagen..." : "Subir imagen de portada"}
                </p>
                <p className="text-xs text-gray-500 mt-1">JPG, PNG, WebP o AVIF (máx. 5 MB)</p>
              </button>
            )}

            <input
              ref={coverInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleCoverUpload(file);
              }}
            />

            <div>
              <label htmlFor="art-cover-alt" className="block text-xs font-semibold text-gray-600 mb-1">
                Texto alternativo (accesibilidad)
              </label>
              <input
                id="art-cover-alt"
                type="text"
                value={coverImageAlt}
                onChange={(e) => setCoverImageAlt(e.target.value)}
                maxLength={250}
                placeholder="Describe brevemente la imagen"
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-verde-dark"
              />
            </div>
          </div>

          {/* Categorías */}
          <div className="rounded-2xl bg-white p-5 shadow-xs border border-gray-200 space-y-3">
            <h2 className="text-sm font-bold text-verde-dark uppercase tracking-wide">
              Categorías temáticas
            </h2>

            {categories.length === 0 ? (
              <p className="text-xs text-gray-500">
                Aún no hay categorías. Crea la primera abajo.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {categories.map((cat) => {
                  const selected = selectedCategoryIds.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleCategory(cat.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                        selected
                          ? "bg-verde-dark text-white"
                          : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                      }`}
                    >
                      {cat.name}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="pt-2 border-t border-gray-100 flex gap-2">
              <input
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleQuickAddCategory();
                  }
                }}
                placeholder="Nueva categoría..."
                maxLength={80}
                className="flex-1 rounded-xl border border-gray-300 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-verde-dark"
              />
              <button
                type="button"
                disabled={addingCategory || newCategoryName.trim().length < 2}
                onClick={() => void handleQuickAddCategory()}
                className="inline-flex items-center gap-1 rounded-xl bg-verde-dark/10 hover:bg-verde-dark/20 text-verde-dark px-3 py-1.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                <Plus size={14} />
                Añadir
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
