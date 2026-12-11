import type {
  BodyWeightEntry,
  Exercise,
  Profile,
  Routine,
  Settings,
  WorkoutSession,
} from '@/lib/domain/types';
import { ApiError, OfflineError, type ApiClient } from './api';
import type { IndexedDBRepository, OutboxOp } from './indexeddb';
import type { AuthUser, FocoRepository } from './repository';

const PULL_EVERY_MS = 5 * 60_000;
const PULL_AT_KEY = 'foco:pull-at';

export type SyncState = 'al-dia' | 'pendiente' | 'sin-conexion' | 'sesion-vencida';

/**
 * Primero el celu, después el servidor:
 * - Leer siempre es local (rápido y anda sin internet).
 * - Cada cambio se guarda local y se anota en una cola; la cola se sube cuando hay conexión.
 * - Cada tanto (y al entrar) se baja lo del servidor, para ver lo cargado desde otro celu.
 */
export class SyncedRepository implements FocoRepository {
  private flushing: Promise<SyncState> | null = null;
  private listeners = new Set<(s: SyncState) => void>();
  private changeListeners = new Set<() => void>();
  state: SyncState = 'al-dia';

  constructor(
    private readonly local: IndexedDBRepository,
    private readonly api: ApiClient,
  ) {
    if (typeof window !== 'undefined') addEventListener('online', () => void this.flush());
  }

  onState(fn: (s: SyncState) => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private setState(s: SyncState) {
    this.state = s;
    for (const fn of this.listeners) fn(s);
  }

  /** Avisa cada vez que cambian los datos del celu (para no mostrar una copia vieja). */
  onChange(fn: () => void) {
    this.changeListeners.add(fn);
    return () => this.changeListeners.delete(fn);
  }
  private changed() {
    for (const fn of this.changeListeners) fn();
  }

  /* ---------- lecturas: siempre del celu ---------- */
  getProfile = () => this.local.getProfile();
  getRoutine = () => this.local.getRoutine();
  listExercises = () => this.local.listExercises();
  replaceCatalog = async (e: Exercise[], at: string) => {
    await this.local.replaceCatalog(e, at);
    this.changed();
  };
  getCatalogSyncedAt = () => this.local.getCatalogSyncedAt();
  listSessions = () => this.local.listSessions();
  getSession = (id: string) => this.local.getSession(id);
  getActiveSession = () => this.local.getActiveSession();
  listBodyWeight = () => this.local.listBodyWeight();
  getSettings = () => this.local.getSettings();

  /* ---------- escrituras: celu + cola ---------- */
  private async queue(key: string, method: OutboxOp['method'], path: string, body?: unknown) {
    this.changed();
    await this.local.enqueue({
      key,
      method,
      path,
      ...(body !== undefined ? { body } : {}),
      at: new Date().toISOString(),
    });
    void this.flush();
  }

  async saveProfile(p: Profile) {
    await this.local.saveProfile(p);
    await this.queue('profile', 'PUT', '/me/profile', {
      name: p.name,
      heightCm: p.heightCm,
      age: p.age,
    });
  }
  async saveRoutine(r: Routine) {
    await this.local.saveRoutine(r);
    await this.queue('routine', 'PUT', '/me/routine', r);
  }
  async saveSettings(s: Settings) {
    await this.local.saveSettings(s);
    await this.queue('settings', 'PUT', '/me/settings', s);
  }
  async saveExercise(e: Exercise) {
    await this.local.saveExercise(e);
    this.changed();
    if (e.custom)
      await this.queue(`exercise:${e.id}`, 'PUT', `/me/exercises/${encodeURIComponent(e.id)}`, e);
  }
  async saveSession(s: WorkoutSession) {
    await this.local.saveSession(s);
    await this.queue(`session:${s.id}`, 'PUT', `/me/sessions/${s.id}`, s);
  }
  async deleteSession(id: string) {
    await this.local.deleteSession(id);
    await this.queue(`session:${id}`, 'DELETE', `/me/sessions/${id}`);
  }
  async saveBodyWeight(b: BodyWeightEntry) {
    await this.local.saveBodyWeight(b);
    await this.queue(`bw:${b.date}`, 'PUT', `/me/bodyweight/${b.date}`, { kg: b.kg });
  }

  /** Borra la cuenta en el servidor (hace falta internet) y todo lo del celu. */
  async clearAll() {
    await this.api.request('DELETE', '/me');
    await this.local.clearUserData();
    this.changed();
  }

  /* ---------- sincronización ---------- */

  pendingCount = async () => (await this.local.pendingOps()).length;

  /** Sube la cola. Devuelve cómo quedó. */
  flush(): Promise<SyncState> {
    this.flushing ??= this.doFlush().finally(() => (this.flushing = null));
    return this.flushing;
  }

  private async doFlush(): Promise<SyncState> {
    if (!this.api.token) return this.state;
    // Vuelve a mirar la cola al terminar: pueden haber entrado cambios mientras subía.
    for (let ops = await this.local.pendingOps(); ops.length; ops = await this.local.pendingOps())
      for (const op of ops) {
        try {
          await this.api.request(op.method, op.path, op.body);
          await this.local.removeOp(op);
        } catch (e) {
          if (e instanceof OfflineError) {
            this.setState('sin-conexion');
            return this.state;
          }
          if (e instanceof ApiError && e.status === 401) {
            this.setState('sesion-vencida');
            return this.state;
          }
          // El servidor rechazó el dato (no va a cambiar reintentando): se descarta para no trabar la cola.
          console.warn('Foco: el servidor rechazó un cambio', op.key, e);
          await this.local.removeOp(op);
        }
      }
    this.setState('al-dia');
    return this.state;
  }

  /**
   * Baja lo del servidor si no hay cambios sin subir (si los hay, primero se suben).
   * Devuelve true si reemplazó los datos del celu.
   */
  async pull(force = false): Promise<boolean> {
    const last = Number(this.api.store.get(PULL_AT_KEY) ?? 0);
    if (!force && Date.now() - last < PULL_EVERY_MS) return false;
    if (!this.api.token) return false;
    await this.api.refreshIfOld();
    if ((await this.flush()) !== 'al-dia') return false;
    try {
      const snap = await this.api.snapshot();
      if ((await this.local.pendingOps()).length) return false; // cambió algo mientras bajaba
      await this.local.replaceUserData(snap);
      this.changed();
      this.api.store.set(PULL_AT_KEY, String(Date.now()));
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) this.setState('sesion-vencida');
      return false;
    }
  }

  /**
   * Después de entrar o registrarse:
   * - Si los datos del celu son de otra persona, se borran.
   * - Si son de la versión sin cuenta (sin dueño), se suben a la cuenta nueva.
   * - Si son de esta misma cuenta, se sube lo pendiente y se baja lo del servidor.
   */
  async adopt(user: AuthUser, profile: Profile, isNew: boolean) {
    const owner = await this.local.getOwner();
    if (owner && owner !== user.id) await this.local.clearUserData();
    this.changed();
    const hadLocalData =
      !owner && ((await this.local.getRoutine()) || (await this.local.listSessions()).length);
    await this.local.setOwner(user.id);
    this.api.store.set(PULL_AT_KEY, null);

    if (isNew && hadLocalData) {
      // Datos de antes de tener cuenta: los sube todos.
      const local = await this.local.getProfile();
      await this.saveProfile({ ...profile, heightCm: local?.heightCm ?? 0, age: local?.age ?? 0 });
      const routine = await this.local.getRoutine();
      if (routine) await this.saveRoutine(routine);
      await this.saveSettings(await this.local.getSettings());
      for (const e of await this.local.listExercises()) if (e.custom) await this.saveExercise(e);
      for (const s of await this.local.listSessions()) await this.saveSession(s);
      for (const b of await this.local.listBodyWeight()) await this.saveBodyWeight(b);
      await this.flush();
      return;
    }
    if (isNew) {
      await this.local.saveProfile(profile);
      this.changed();
      return;
    }
    await this.pull(true);
  }

  async forget() {
    await this.local.clearUserData();
    this.changed();
    this.api.store.set(PULL_AT_KEY, null);
  }
}
