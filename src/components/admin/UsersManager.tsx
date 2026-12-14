import { useState, type FormEvent } from "react";
import { UserPlus, KeyRound, Shield, Trash2, CheckCircle2, Loader2 } from "lucide-react";
import type { PublicUser } from "../../server/db";

interface CurrentUser {
  id: number;
  email: string;
  name: string;
  role: "admin" | "editor";
}

interface Props {
  currentUser: CurrentUser;
  initialUsers: PublicUser[];
}

export default function UsersManager({ currentUser, initialUsers }: Props) {
  const isAdmin = currentUser.role === "admin";
  const [users, setUsers] = useState<PublicUser[]>(initialUsers);

  // Mi cuenta
  const [myName, setMyName] = useState(currentUser.name);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [accountMsg, setAccountMsg] = useState<string | null>(null);
  const [accountErr, setAccountErr] = useState<string | null>(null);
  const [savingAccount, setSavingAccount] = useState(false);

  // Nuevo usuario (solo admin)
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"editor" | "admin">("editor");
  const [usersMsg, setUsersMsg] = useState<string | null>(null);
  const [usersErr, setUsersErr] = useState<string | null>(null);
  const [creatingUser, setCreatingUser] = useState(false);

  async function handleAccountUpdate(e: FormEvent) {
    e.preventDefault();
    setSavingAccount(true);
    setAccountMsg(null);
    setAccountErr(null);
    try {
      const payload: Record<string, string> = { name: myName };
      if (newPassword) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword;
      }
      const res = await fetch("/api/admin/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        setAccountErr(data.error || "No se pudo actualizar tu cuenta.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setAccountMsg("Datos de cuenta actualizados correctamente.");
    } catch {
      setAccountErr("Error de conexión.");
    } finally {
      setSavingAccount(false);
    }
  }

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    setCreatingUser(true);
    setUsersMsg(null);
    setUsersErr(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name, password, role }),
      });
      const data = (await res.json()) as { success?: boolean; user?: PublicUser; error?: string };
      if (!res.ok || !data.success || !data.user) {
        setUsersErr(data.error || "No se pudo crear el usuario.");
        return;
      }
      setUsers((prev) => [...prev, data.user!]);
      setEmail("");
      setName("");
      setPassword("");
      setRole("editor");
      setUsersMsg(`Usuario ${data.user.email} creado correctamente.`);
    } catch {
      setUsersErr("Error de conexión.");
    } finally {
      setCreatingUser(false);
    }
  }

  async function toggleUserActive(u: PublicUser) {
    setUsersErr(null);
    setUsersMsg(null);
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !u.isActive }),
      });
      const data = (await res.json()) as { success?: boolean; user?: PublicUser; error?: string };
      if (!res.ok || !data.success || !data.user) {
        setUsersErr(data.error || "No se pudo actualizar el usuario.");
        return;
      }
      setUsers((prev) => prev.map((item) => (item.id === u.id ? data.user! : item)));
      setUsersMsg(
        data.user.isActive
          ? `Cuenta ${u.email} activada nuevamente.`
          : `Cuenta ${u.email} desactivada.`
      );
    } catch {
      setUsersErr("Error de conexión.");
    }
  }

  async function resetUserPassword(u: PublicUser) {
    const nextPw = window.prompt(`Nueva contraseña para ${u.email} (mínimo 8 caracteres):`);
    if (!nextPw) return;
    setUsersErr(null);
    setUsersMsg(null);
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword: nextPw }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        setUsersErr(data.error || "No se pudo actualizar la contraseña.");
        return;
      }
      setUsersMsg(`Contraseña actualizada para ${u.email}.`);
    } catch {
      setUsersErr("Error de conexión.");
    }
  }

  async function handleDeleteUser(u: PublicUser) {
    if (!window.confirm(`¿Eliminar permanentemente la cuenta ${u.email}?`)) return;
    setUsersErr(null);
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, { method: "DELETE" });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        setUsersErr(data.error || "No se pudo eliminar el usuario.");
        return;
      }
      setUsers((prev) => prev.filter((item) => item.id !== u.id));
      setUsersMsg(`Usuario ${u.email} eliminado correctamente.`);
    } catch {
      setUsersErr("Error de conexión.");
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-verde-dark">
          {isAdmin ? "Usuarios y mi cuenta" : "Mi cuenta"}
        </h1>
        <p className="text-sm text-gray-600 mt-0.5">
          Actualiza tu contraseña o gestiona los accesos al administrador de contenidos.
        </p>
      </div>

      {/* Mi cuenta */}
      <section className="rounded-2xl bg-white p-6 shadow-xs border border-gray-200 max-w-xl space-y-4">
        <div className="flex items-center gap-2 text-verde-dark font-bold">
          <KeyRound size={18} />
          <h2>Mi perfil y contraseña</h2>
        </div>

        {accountErr && (
          <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-sm text-red-700">
            {accountErr}
          </div>
        )}
        {accountMsg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-sm text-emerald-800 flex items-center gap-2">
            <CheckCircle2 size={16} />
            {accountMsg}
          </div>
        )}

        <form onSubmit={handleAccountUpdate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Correo</label>
            <input
              type="email"
              disabled
              value={currentUser.email}
              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-500"
            />
          </div>

          <div>
            <label htmlFor="my-name" className="block text-xs font-semibold text-gray-600 mb-1">
              Nombre visible
            </label>
            <input
              id="my-name"
              type="text"
              required
              value={myName}
              onChange={(e) => setMyName(e.target.value)}
              className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-verde-dark"
            />
          </div>

          <div className="pt-2 border-t border-gray-100 space-y-3">
            <p className="text-xs font-semibold text-gray-500">
              Cambiar contraseña (deja vacío si no deseas cambiarla)
            </p>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Contraseña actual"
              autoComplete="current-password"
              className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-verde-dark"
            />
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Nueva contraseña (mínimo 8 caracteres)"
              autoComplete="new-password"
              className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-verde-dark"
            />
          </div>

          <button
            type="submit"
            disabled={savingAccount}
            className="inline-flex items-center gap-2 rounded-full bg-verde-dark hover:bg-[#044930] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50 cursor-pointer"
          >
            {savingAccount && <Loader2 size={15} className="animate-spin" />}
            Guardar cambios
          </button>
        </form>
      </section>

      {/* Gestión de usuarios (solo admin) */}
      {isAdmin && (
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-verde-dark font-bold">
            <Shield size={18} />
            <h2>Usuarios del equipo</h2>
          </div>

          {usersErr && (
            <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-sm text-red-700">
              {usersErr}
            </div>
          )}
          {usersMsg && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-sm text-emerald-800 flex items-center gap-2">
              <CheckCircle2 size={16} />
              {usersMsg}
            </div>
          )}

          <form
            onSubmit={handleCreateUser}
            className="rounded-2xl bg-white p-5 shadow-xs border border-gray-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Nombre *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. María López"
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-verde-dark"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Correo *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="editor@amerandu.com"
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-verde-dark"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Contraseña *</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mín. 8 caracteres"
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-verde-dark"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Rol</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as "editor" | "admin")}
                className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-verde-dark"
              >
                <option value="editor">Editor (artículos y fechas)</option>
                <option value="admin">Administrador (todo)</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={creatingUser}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-verde-dark hover:bg-[#044930] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 cursor-pointer"
            >
              <UserPlus size={15} />
              Crear
            </button>
          </form>

          <div className="rounded-2xl bg-white shadow-xs border border-gray-200 overflow-hidden">
            <ul className="divide-y divide-gray-100">
              {users.map((u) => {
                const isSelf = u.id === currentUser.id;
                return (
                  <li
                    key={u.id}
                    className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-sm text-texto">{u.name}</p>
                        <span className="text-[11px] font-semibold uppercase px-2 py-0.5 rounded-full bg-verde-dark/10 text-verde-dark">
                          {u.role}
                        </span>
                        {!u.isActive && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                            Desactivado
                          </span>
                        )}
                        {isSelf && (
                          <span className="text-[11px] font-medium text-gray-400">(Tú)</span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500">{u.email}</p>
                    </div>

                    {!isSelf && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void toggleUserActive(u)}
                          className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-gray-300 hover:bg-gray-50 cursor-pointer"
                        >
                          {u.isActive ? "Desactivar" : "Activar"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void resetUserPassword(u)}
                          className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-gray-300 hover:bg-gray-50 cursor-pointer"
                        >
                          Cambiar clave
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteUser(u)}
                          title="Eliminar usuario"
                          className="p-1.5 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}
    </div>
  );
}
