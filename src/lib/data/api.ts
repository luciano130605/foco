import { AuthError, type AuthService, type AuthUser, type Snapshot } from './repository';
import type { Profile } from '@/lib/domain/types';

const TOKEN_KEY = 'foco:token';
const TOKEN_AT_KEY = 'foco:token-at';
/** La guarda de las páginas (AppLayout) mira esta clave para saber si hay sesión. */
export const SESSION_KEY = 'foco:sesion';
const REFRESH_AFTER_MS = 7 * 86_400_000;

export const API_URL: string = import.meta.env.PUBLIC_API_URL ?? 'http://localhost:8080';

/** Dónde se guarda el token; en tests se usa uno en memoria. */
export interface TokenStore {
  get(key: string): string | null;
  set(key: string, value: string | null): void;
}

export const browserStore: TokenStore = {
  get: (k) => (typeof localStorage === 'undefined' ? null : localStorage.getItem(k)),
  set: (k, v) => {
    if (typeof localStorage === 'undefined') return;
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  },
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Sin conexión o el servidor no respondió. */
export class OfflineError extends Error {
  constructor() {
    super('Sin conexión');
    this.name = 'OfflineError';
  }
}

interface SessionResponse {
  token: string;
  user: AuthUser;
  profile: Profile;
}

export class ApiClient {
  constructor(
    private readonly base = API_URL,
    readonly store: TokenStore = browserStore,
    private readonly fetchImpl: typeof fetch = (...a) => fetch(...a),
  ) {}

  get token() {
    return this.store.get(TOKEN_KEY);
  }

  setSession(r: SessionResponse | null) {
    this.store.set(TOKEN_KEY, r?.token ?? null);
    this.store.set(TOKEN_AT_KEY, r ? String(Date.now()) : null);
    this.store.set(SESSION_KEY, r ? JSON.stringify(r.user) : null);
  }

  currentUser(): AuthUser | null {
    const raw = this.store.get(SESSION_KEY);
    if (!raw || !this.token) return null;
    try {
      return JSON.parse(raw) as AuthUser;
    } catch {
      return null;
    }
  }

  async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await this.fetchImpl(this.base + path, {
        method,
        headers: {
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
    } catch {
      throw new OfflineError();
    }
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) throw new ApiError(res.status, data.error ?? `Error ${res.status}`);
    return data as T;
  }

  snapshot() {
    return this.request<Snapshot>('GET', '/me/snapshot');
  }

  /** Renueva el token si tiene más de una semana (así no vence mientras se usa la app). */
  async refreshIfOld() {
    const at = Number(this.store.get(TOKEN_AT_KEY) ?? 0);
    if (!this.token || Date.now() - at < REFRESH_AFTER_MS) return;
    try {
      this.setSession(await this.request<SessionResponse>('POST', '/auth/refresh'));
    } catch {
      // Sin conexión o token ya vencido: se resuelve en el próximo pedido.
    }
  }
}

function toAuthError(e: unknown): never {
  if (e instanceof OfflineError)
    throw new AuthError(
      'No hay conexión. Para entrar o crear la cuenta necesitás internet.',
      'sin-conexion',
    );
  if (e instanceof ApiError) {
    if (e.status === 409) throw new AuthError(e.message, 'email-en-uso');
    if (e.status === 401) throw new AuthError(e.message, 'credenciales');
    if (e.status === 429) throw new AuthError('Muchos intentos. Esperá un minuto.', 'credenciales');
    throw new AuthError(
      'Revisá los datos: el email tiene que ser válido y la contraseña de 8 o más.',
      'datos-invalidos',
    );
  }
  throw e;
}

/**
 * Cuenta en el servidor. `onSession` se llama después de entrar o registrarse,
 * para que el repositorio acomode los datos del celu.
 */
export class ApiAuthService implements AuthService {
  constructor(
    private readonly api: ApiClient,
    private readonly onSession: (user: AuthUser, profile: Profile, isNew: boolean) => Promise<void>,
    private readonly onLogout: () => Promise<void>,
  ) {}

  async register(name: string, email: string, password: string) {
    const r = await this.api
      .request<SessionResponse>('POST', '/auth/register', { name, email, password })
      .catch(toAuthError);
    this.api.setSession(r);
    await this.onSession(r.user, r.profile, true);
    return r.user;
  }

  async login(email: string, password: string) {
    const r = await this.api
      .request<SessionResponse>('POST', '/auth/login', { email, password })
      .catch(toAuthError);
    this.api.setSession(r);
    await this.onSession(r.user, r.profile, false);
    return r.user;
  }

  async logout() {
    this.api.setSession(null);
    await this.onLogout();
  }

  async currentUser() {
    return this.api.currentUser();
  }
}
