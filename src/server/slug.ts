/**
 * Utilidades de slugs amigables en español y formateo de fechas sin desfase horario.
 */

const MONTHS_ES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

export function slugify(input: string, maxLength = 96): string {
  const clean = input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/g, "");
  return clean || "articulo";
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const check = new Date(Date.UTC(y, m - 1, d));
  return (
    check.getUTCFullYear() === y &&
    check.getUTCMonth() === m - 1 &&
    check.getUTCDate() === d
  );
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function parseDateParts(isoDate: string): { day: string; month: string; year: string } {
  const dateOnly = isoDate.slice(0, 10);
  if (!isIsoDate(dateOnly)) {
    return { day: "--", month: "", year: "" };
  }
  const [year, monthStr, dayStr] = dateOnly.split("-");
  const monthIndex = Number(monthStr) - 1;
  return {
    day: String(Number(dayStr)).padStart(2, "0"),
    month: MONTHS_ES[monthIndex] ?? "",
    year,
  };
}

export function formatShortDate(isoDate: string | null | undefined): string {
  if (!isoDate) return "";
  const dateOnly = isoDate.slice(0, 10);
  if (!isIsoDate(dateOnly)) return "";
  const [year, month, day] = dateOnly.split("-");
  return `${day}/${month}/${year}`;
}

export function formatLongDate(isoDate: string | null | undefined): string {
  if (!isoDate) return "";
  const { day, month, year } = parseDateParts(isoDate);
  if (!month) return "";
  return `${Number(day)} de ${month.toLowerCase()} de ${year}`;
}
