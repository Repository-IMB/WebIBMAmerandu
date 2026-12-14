/**
 * Utilidades de autenticación, contraseñas (PBKDF2-SHA256 vía Web Crypto),
 * validación anti-CSRF por Origin y rate limiting de login sobre KV.
 */

const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const HASH_BYTES = 32;
const LOGIN_MAX_ATTEMPTS = 8;
const LOGIN_WINDOW_SECONDS = 15 * 60;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function deriveKey(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: salt as BufferSource,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    HASH_BYTES * 8
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const derived = await deriveKey(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToBase64(salt)}$${bytesToBase64(derived)}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > 100_000) return false;
  try {
    const salt = base64ToBytes(parts[2]);
    const expected = base64ToBytes(parts[3]);
    const actual = await deriveKey(password, salt, iterations);
    return constantTimeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function validatePasswordStrength(password: string): string | null {
  if (typeof password !== "string" || password.length < 8) {
    return "La contraseña debe tener al menos 8 caracteres.";
  }
  if (password.length > 128) {
    return "La contraseña no puede superar los 128 caracteres.";
  }
  return null;
}

export function validateEmail(email: string): boolean {
  return typeof email === "string" && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function isSameOriginRequest(request: Request): boolean {
  const expectedOrigin = new URL(request.url).origin;
  const origin = request.headers.get("Origin");
  if (origin) {
    return origin === expectedOrigin;
  }
  const referer = request.headers.get("Referer");
  if (referer) {
    try {
      return new URL(referer).origin === expectedOrigin;
    } catch {
      return false;
    }
  }
  // En peticiones fetch/form del navegador siempre viene Origin o Referer.
  return false;
}

function loginLimitKey(identifier: string): string {
  return `ratelimit:login:${identifier.toLowerCase().slice(0, 180)}`;
}

export async function isLoginRateLimited(kv: KVNamespace | undefined, identifier: string): Promise<boolean> {
  if (!kv) return false;
  try {
    const raw = await kv.get(loginLimitKey(identifier));
    const count = raw ? Number(raw) : 0;
    return Number.isFinite(count) && count >= LOGIN_MAX_ATTEMPTS;
  } catch {
    return false;
  }
}

export async function recordLoginFailure(kv: KVNamespace | undefined, identifier: string): Promise<void> {
  if (!kv) return;
  try {
    const key = loginLimitKey(identifier);
    const raw = await kv.get(key);
    const count = raw ? Number(raw) : 0;
    const next = (Number.isFinite(count) ? count : 0) + 1;
    await kv.put(key, String(next), { expirationTtl: LOGIN_WINDOW_SECONDS });
  } catch {
    // No bloquear el flujo si KV falla momentáneamente.
  }
}

export async function clearLoginFailures(kv: KVNamespace | undefined, identifier: string): Promise<void> {
  if (!kv) return;
  try {
    await kv.delete(loginLimitKey(identifier));
  } catch {
    // Ignorar errores transitorios.
  }
}
