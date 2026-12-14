import { useCallback, useState, type FormEvent } from "react";
import { Plus, Pencil, Trash2, Check, X, Tags } from "lucide-react";
import FeedbackBanner, { type FeedbackMessage } from "./FeedbackBanner";
import type { Category } from "../../server/db";

interface Props {
  initialCategories: Category[];
}

export default function CategoriesManager({ initialCategories }: Props) {
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState("");
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);
  const clearFeedback = useCallback(() => setFeedback(null), []);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    const trimmed = newName.trim();
    if (trimmed.length < 2) return;
    setLoading(true);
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
      setCategories((prev) =>
        [...prev, data.category!].sort((a, b) => a.name.localeCompare(b.name))
      );
      setNewName("");
      setFeedback({ type: "success", text: `Categoría «${data.category.name}» creada correctamente.` });
    } catch {
      setFeedback({ type: "error", text: "Error de conexión." });
    } finally {
      setLoading(false);
    }
  }

  async function handleRename(id: number) {
    const trimmed = editingName.trim();
    if (trimmed.length < 2) return;
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/categories/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = (await res.json()) as { success?: boolean; category?: Category; error?: string };
      if (!res.ok || !data.success || !data.category) {
        setFeedback({ type: "error", text: data.error || "No se pudo actualizar la categoría." });
        return;
      }
      setCategories((prev) =>
        prev
          .map((c) => (c.id === id ? { ...c, name: data.category!.name, slug: data.category!.slug } : c))
          .sort((a, b) => a.name.localeCompare(b.name))
      );
      setEditingId(null);
      setFeedback({ type: "success", text: `Categoría actualizada a «${data.category.name}».` });
    } catch {
      setFeedback({ type: "error", text: "Error de conexión." });
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(cat: Category) {
    const note = cat.articleCount
      ? ` Está asignada a ${cat.articleCount} artículo(s); los artículos no se eliminarán.`
      : "";
    if (!window.confirm(`¿Eliminar la categoría "${cat.name}"?${note}`)) return;
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/categories/${cat.id}`, { method: "DELETE" });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        setFeedback({ type: "error", text: data.error || "No se pudo eliminar." });
        return;
      }
      setCategories((prev) => prev.filter((c) => c.id !== cat.id));
      setFeedback({ type: "success", text: `Categoría «${cat.name}» eliminada.` });
    } catch {
      setFeedback({ type: "error", text: "Error de conexión." });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <FeedbackBanner feedback={feedback} onDismiss={clearFeedback} />
      <div>
        <h1 className="text-2xl font-bold text-verde-dark">Categorías temáticas</h1>
        <p className="text-sm text-gray-600 mt-0.5">
          Organiza los artículos por temas para facilitar la búsqueda de los lectores.
        </p>
      </div>

      <form
        onSubmit={handleCreate}
        className="rounded-2xl bg-white p-5 shadow-xs border border-gray-200 flex flex-col sm:flex-row gap-3"
      >
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Ej. Literatura latinoamericana, Crónicas, Pensamiento..."
          maxLength={80}
          className="flex-1 rounded-xl border border-gray-300 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-verde-dark"
        />
        <button
          type="submit"
          disabled={loading || newName.trim().length < 2}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-verde-dark hover:bg-[#044930] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50 cursor-pointer"
        >
          <Plus size={16} />
          Crear categoría
        </button>
      </form>

      <div className="rounded-2xl bg-white shadow-xs border border-gray-200 overflow-hidden">
        {categories.length === 0 ? (
          <div className="p-10 text-center text-gray-500">
            <Tags size={32} className="mx-auto text-gray-300 mb-2" />
            <p className="text-sm">No hay categorías creadas todavía.</p>
          </div>
        ) : (
          <ul className="divide-y divide-gray-100">
            {categories.map((cat) => (
              <li
                key={cat.id}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                {editingId === cat.id ? (
                  <div className="flex items-center gap-2 flex-1">
                    <input
                      type="text"
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      maxLength={80}
                      className="flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-verde-dark"
                    />
                    <button
                      type="button"
                      onClick={() => void handleRename(cat.id)}
                      className="p-2 rounded-lg bg-verde-dark text-white cursor-pointer"
                      title="Guardar"
                    >
                      <Check size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="p-2 rounded-lg bg-gray-100 text-gray-600 cursor-pointer"
                      title="Cancelar"
                    >
                      <X size={15} />
                    </button>
                  </div>
                ) : (
                  <>
                    <div>
                      <p className="font-semibold text-sm text-texto">{cat.name}</p>
                      <p className="text-xs text-gray-500">
                        /{cat.slug} · {cat.articleCount ?? 0} artículo(s)
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(cat.id);
                          setEditingName(cat.name);
                        }}
                        className="p-2 rounded-lg text-gray-500 hover:text-verde-dark hover:bg-gray-100 cursor-pointer"
                        title="Renombrar"
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(cat)}
                        className="p-2 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        title="Eliminar"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
