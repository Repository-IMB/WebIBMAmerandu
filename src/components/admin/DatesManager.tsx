import { useCallback, useState, type FormEvent } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  Calendar,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  X,
} from "lucide-react";
import FeedbackBanner, { type FeedbackMessage } from "./FeedbackBanner";
import type { ImportantDate } from "../../server/db";

interface Props {
  initialDates: ImportantDate[];
}

const MONTHS_ES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

function splitDate(iso: string): { day: string; month: string; year: string } {
  const [y, m, d] = iso.slice(0, 10).split("-");
  const idx = Number(m) - 1;
  return {
    day: d || "--",
    month: MONTHS_ES[idx] ?? "",
    year: y || "",
  };
}

export default function DatesManager({ initialDates }: Props) {
  const [dates, setDates] = useState<ImportantDate[]>(initialDates);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [eventDate, setEventDate] = useState(new Date().toISOString().slice(0, 10));
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [isActive, setIsActive] = useState(true);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);
  const clearFeedback = useCallback(() => setFeedback(null), []);

  function resetForm() {
    setEditingId(null);
    setEventDate(new Date().toISOString().slice(0, 10));
    setTitle("");
    setDescription("");
    setLinkUrl("");
    setIsActive(true);
  }

  function startEdit(item: ImportantDate) {
    setEditingId(item.id);
    setEventDate(item.eventDate);
    setTitle(item.title);
    setDescription(item.description);
    setLinkUrl(item.linkUrl ?? "");
    setIsActive(item.isActive);
    setFeedback(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);

    const payload = {
      eventDate,
      title,
      description,
      linkUrl: linkUrl.trim() || null,
      isActive,
    };

    try {
      const wasEditing = editingId !== null;
      const url = editingId ? `/api/admin/dates/${editingId}` : "/api/admin/dates";
      const method = editingId ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        success?: boolean;
        date?: ImportantDate;
        error?: string;
      };

      if (!res.ok || !data.success || !data.date) {
        setFeedback({ type: "error", text: data.error || "No se pudo guardar la fecha." });
        return;
      }

      setDates((prev) => {
        const next = editingId
          ? prev.map((d) => (d.id === editingId ? data.date! : d))
          : [data.date!, ...prev];
        return next.sort((a, b) => b.eventDate.localeCompare(a.eventDate));
      });
      resetForm();
      setFeedback({
        type: "success",
        text: wasEditing
          ? `Fecha «${data.date.title}» actualizada correctamente.`
          : `Fecha «${data.date.title}» agregada y publicada en el cronograma.`,
      });
    } catch {
      setFeedback({ type: "error", text: "Error de conexión al guardar." });
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(item: ImportantDate) {
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/dates/${item.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventDate: item.eventDate,
          title: item.title,
          description: item.description,
          linkUrl: item.linkUrl,
          isActive: !item.isActive,
        }),
      });
      const data = (await res.json()) as { success?: boolean; date?: ImportantDate; error?: string };
      if (!res.ok || !data.success || !data.date) {
        setFeedback({ type: "error", text: data.error || "No se pudo actualizar." });
        return;
      }
      setDates((prev) => prev.map((d) => (d.id === item.id ? data.date! : d)));
      setFeedback({
        type: "success",
        text: data.date.isActive
          ? `Fecha «${item.title}» ahora es visible en el sitio.`
          : `Fecha «${item.title}» ocultada del sitio público.`,
      });
    } catch {
      setFeedback({ type: "error", text: "Error de conexión." });
    }
  }

  async function handleDelete(item: ImportantDate) {
    if (!window.confirm(`¿Eliminar la fecha "${item.title}"?`)) return;
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/dates/${item.id}`, { method: "DELETE" });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        setFeedback({ type: "error", text: data.error || "No se pudo eliminar." });
        return;
      }
      setDates((prev) => prev.filter((d) => d.id !== item.id));
      if (editingId === item.id) resetForm();
      setFeedback({ type: "success", text: `Fecha «${item.title}» eliminada correctamente.` });
    } catch {
      setFeedback({ type: "error", text: "Error de conexión." });
    }
  }

  const preview = splitDate(eventDate);

  return (
    <div className="space-y-6">
      <FeedbackBanner feedback={feedback} onDismiss={clearFeedback} />
      <div>
        <h1 className="text-2xl font-bold text-verde-dark">Fechas importantes</h1>
        <p className="text-sm text-gray-600 mt-0.5">
          Las próximas 4 fechas activas aparecen automáticamente en la sección «Más allá de los libros» de la portada, y todas en el cronograma completo.
        </p>
      </div>

      {/* Formulario + Vista previa */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-2 rounded-2xl bg-white p-5 shadow-xs border border-gray-200 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-verde-dark">
              {editingId ? "Editar fecha" : "Agregar nueva fecha"}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1 text-xs font-semibold text-gray-500 hover:text-gray-800 cursor-pointer"
              >
                <X size={14} />
                Cancelar edición
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="date-value" className="block text-xs font-semibold text-gray-600 mb-1">
                Fecha del evento *
              </label>
              <input
                id="date-value"
                type="date"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-verde-dark"
              />
            </div>

            <div>
              <label htmlFor="date-title" className="block text-xs font-semibold text-gray-600 mb-1">
                Título del encuentro *
              </label>
              <input
                id="date-title"
                type="text"
                required
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Conversatorio sobre Borges"
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-verde-dark"
              />
            </div>
          </div>

          <div>
            <label htmlFor="date-desc" className="block text-xs font-semibold text-gray-600 mb-1">
              Descripción breve *
            </label>
            <textarea
              id="date-desc"
              rows={2}
              required
              maxLength={400}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Hora, modalidad o tema del encuentro..."
              className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-verde-dark"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <label htmlFor="date-link" className="block text-xs font-semibold text-gray-600 mb-1">
                Enlace de inscripción o info (opcional)
              </label>
              <input
                id="date-link"
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-verde-dark"
              />
            </div>

            <label className="inline-flex items-center gap-2.5 text-sm font-medium text-gray-700 pt-4 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-4 h-4 accent-verde-dark rounded"
              />
              Visible en la página pública
            </label>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-full bg-verde-dark hover:bg-[#044930] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50 cursor-pointer"
            >
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Plus size={16} />}
              {editingId ? "Guardar cambios" : "Agregar fecha"}
            </button>
          </div>
        </form>

        {/* Vista previa */}
        <div className="rounded-2xl bg-[#f8f8f8] p-5 border border-gray-200 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wide text-gray-500">
            Vista previa en la web
          </p>
          <div className="grid grid-cols-[84px_1fr] gap-4 items-start bg-white p-4 rounded-xl border border-gray-100">
            <div className="flex flex-col justify-center min-h-[72px] p-2.5 rounded-xl bg-[#FDF5D7] text-center font-bold leading-tight text-texto">
              <span className="text-lg">{preview.day}</span>
              <span className="text-sm">{preview.month}</span>
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm uppercase leading-snug text-texto">
                {title || "Título del encuentro"}
              </h3>
              <p className="text-xs text-gray-600 mt-1.5 leading-relaxed">
                {description || "Aquí aparecerá la descripción breve del evento."}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Listado */}
      <div className="rounded-2xl bg-white shadow-xs border border-gray-200 overflow-hidden">
        {dates.length === 0 ? (
          <div className="p-10 text-center text-gray-500">
            <Calendar size={32} className="mx-auto text-gray-300 mb-2" />
            <p className="text-sm">Aún no hay fechas importantes cargadas.</p>
          </div>
        ) : (
          <ul className="divide-y divide-gray-100">
            {dates.map((item) => {
              const parts = splitDate(item.eventDate);
              return (
                <li
                  key={item.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center gap-4 justify-between"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="w-20 shrink-0 rounded-xl bg-[#FDF5D7] py-2 px-2 text-center font-bold leading-tight text-texto">
                      <div className="text-base">{parts.day}</div>
                      <div className="text-xs">{parts.month}</div>
                      <div className="text-[10px] text-gray-500 font-medium">{parts.year}</div>
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-sm text-texto uppercase">{item.title}</h3>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                            item.isActive
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-gray-200 text-gray-600"
                          }`}
                        >
                          {item.isActive ? "Visible" : "Oculta"}
                        </span>
                      </div>
                      <p className="text-xs text-gray-600">{item.description}</p>
                      {item.linkUrl && (
                        <a
                          href={item.linkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-verde-dark hover:underline"
                        >
                          <ExternalLink size={12} />
                          {item.linkUrl}
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 self-end sm:self-center shrink-0">
                    <button
                      type="button"
                      onClick={() => void toggleActive(item)}
                      title={item.isActive ? "Ocultar" : "Mostrar"}
                      className="p-2 rounded-lg text-gray-500 hover:text-verde-dark hover:bg-gray-100 cursor-pointer"
                    >
                      {item.isActive ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      title="Editar"
                      className="p-2 rounded-lg text-gray-500 hover:text-verde-dark hover:bg-gray-100 cursor-pointer"
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(item)}
                      title="Eliminar"
                      className="p-2 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
