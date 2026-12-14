import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { FALLBACK_EXERCISES, withOwnImage } from '@/lib/domain/catalog';
import {
  DEFAULT_SETTINGS,
  type BodyWeightEntry,
  type Exercise,
  type Profile,
  type Routine,
  type Settings,
  type WorkoutSession,
} from '@/lib/domain/types';
import type { FocoRepository, Snapshot } from './repository';

/** Un cambio guardado en el celu que todavía no se subió al servidor. */
export interface OutboxOp {
  /** Una op por dato: si cambia dos veces antes de subir, queda solo la última. */
  key: string;
  method: 'PUT' | 'DELETE';
  path: string;
  body?: unknown;
  at: string;
}

interface FocoDB extends DBSchema {
  kv: { key: string; value: unknown };
  /** Ejercicios creados por el usuario. */
  exercises: { key: string; value: Exercise };
  /** Ejercicios bajados de wger. */
  catalog: { key: string; value: Exercise };
  sessions: { key: string; value: WorkoutSession; indexes: { byStart: string } };
  bodyweight: { key: string; value: BodyWeightEntry };
  /** Versión 1 (cuentas locales). Ya no se usa: la cuenta vive en el servidor. */
  credentials: { key: string; value: unknown };
  outbox: { key: string; value: OutboxOp; indexes: { byAt: string } };
}

const DB_NAME = 'foco';
const DB_VERSION = 3;

/** Ordena por nombre en español. Un solo Collator es mucho más rápido que localeCompare en cada comparación. */
const byName = new Intl.Collator('es');

export function openFocoDB(name = DB_NAME): Promise<IDBPDatabase<FocoDB>> {
  return openDB<FocoDB>(name, DB_VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore('kv');
        db.createObjectStore('exercises', { keyPath: 'id' });
        const sessions = db.createObjectStore('sessions', { keyPath: 'id' });
        sessions.createIndex('byStart', 'startedAt');
        db.createObjectStore('bodyweight', { keyPath: 'date' });
        db.createObjectStore('credentials', { keyPath: 'email' });
      }
      if (oldVersion < 2) db.createObjectStore('catalog', { keyPath: 'id' });
      if (oldVersion < 3)
        db.createObjectStore('outbox', { keyPath: 'key' }).createIndex('byAt', 'at');
    },
  });
}

export class IndexedDBRepository implements FocoRepository {
  private db: Promise<IDBPDatabase<FocoDB>> | undefined;

  constructor(private readonly name = DB_NAME) {}

  /** Se abre recién cuando hace falta (en el servidor no hay IndexedDB). */
  private conn(): Promise<IDBPDatabase<FocoDB>> {
    this.db ??= openFocoDB(this.name);
    return this.db;
  }

  async getProfile() {
    return ((await (await this.conn()).get('kv', 'profile')) as Profile | undefined) ?? null;
  }
  async saveProfile(profile: Profile) {
    await (await this.conn()).put('kv', profile, 'profile');
  }

  async getRoutine() {
    return ((await (await this.conn()).get('kv', 'routine')) as Routine | undefined) ?? null;
  }
  async saveRoutine(routine: Routine) {
    await (await this.conn()).put('kv', routine, 'routine');
  }

  async listExercises() {
    const db = await this.conn();
    const [api, own] = await Promise.all([db.getAll('catalog'), db.getAll('exercises')]);
    const byId = new Map<string, Exercise>(FALLBACK_EXERCISES.map((e) => [e.id, e]));
    for (const e of [...api, ...own]) byId.set(e.id, e);
    return [...byId.values()].map(withOwnImage).sort((a, b) => byName.compare(a.name, b.name));
  }
  async saveExercise(exercise: Exercise) {
    await (await this.conn()).put('exercises', exercise);
  }
  async replaceCatalog(exercises: Exercise[], syncedAt: string) {
    const db = await this.conn();
    const tx = db.transaction(['catalog', 'kv'], 'readwrite');
    const store = tx.objectStore('catalog');
    await store.clear();
    await Promise.all(exercises.map((e) => store.put(e)));
    await tx.objectStore('kv').put(syncedAt, 'catalogSyncedAt');
    await tx.done;
  }
  async getCatalogSyncedAt() {
    return ((await (await this.conn()).get('kv', 'catalogSyncedAt')) as string | undefined) ?? null;
  }

  async listSessions() {
    return (await this.conn()).getAllFromIndex('sessions', 'byStart');
  }
  async getSession(id: string) {
    return (await (await this.conn()).get('sessions', id)) ?? null;
  }
  async saveSession(session: WorkoutSession) {
    await (await this.conn()).put('sessions', session);
  }
  async deleteSession(id: string) {
    await (await this.conn()).delete('sessions', id);
  }
  async getActiveSession() {
    const all = await this.listSessions();
    return all.findLast((s) => s.finishedAt === null) ?? null;
  }

  async listBodyWeight() {
    return (await this.conn()).getAll('bodyweight');
  }
  async saveBodyWeight(entry: BodyWeightEntry) {
    await (await this.conn()).put('bodyweight', entry);
  }

  async getSettings() {
    const s = (await (await this.conn()).get('kv', 'settings')) as Settings | undefined;
    return s ?? structuredClone(DEFAULT_SETTINGS);
  }
  async saveSettings(settings: Settings) {
    await (await this.conn()).put('kv', settings, 'settings');
  }

  async clearAll() {
    const db = await this.conn();
    const tx = db.transaction(
      ['kv', 'exercises', 'catalog', 'sessions', 'bodyweight', 'credentials', 'outbox'],
      'readwrite',
    );
    await Promise.all([...tx.objectStoreNames].map((n) => tx.objectStore(n).clear()));
    await tx.done;
  }

  /** Borra los datos del usuario (deja la lista de ejercicios de wger). */
  async clearUserData() {
    const db = await this.conn();
    const tx = db.transaction(['kv', 'exercises', 'sessions', 'bodyweight', 'outbox'], 'readwrite');
    const kv = tx.objectStore('kv');
    await Promise.all([
      kv.delete('profile'),
      kv.delete('routine'),
      kv.delete('settings'),
      kv.delete('owner'),
      tx.objectStore('exercises').clear(),
      tx.objectStore('sessions').clear(),
      tx.objectStore('bodyweight').clear(),
      tx.objectStore('outbox').clear(),
    ]);
    await tx.done;
  }

  /** Reemplaza todo lo del usuario por lo que vino del servidor. */
  async replaceUserData(s: Snapshot) {
    const db = await this.conn();
    const tx = db.transaction(['kv', 'exercises', 'sessions', 'bodyweight'], 'readwrite');
    const kv = tx.objectStore('kv');
    const ex = tx.objectStore('exercises');
    const se = tx.objectStore('sessions');
    const bw = tx.objectStore('bodyweight');
    await Promise.all([ex.clear(), se.clear(), bw.clear()]);
    await Promise.all([
      kv.put(s.profile, 'profile'),
      s.routine ? kv.put(s.routine, 'routine') : kv.delete('routine'),
      s.settings ? kv.put(s.settings, 'settings') : kv.delete('settings'),
      ...s.exercises.map((e) => ex.put(e)),
      ...s.sessions.map((x) => se.put(x)),
      ...s.bodyweight.map((b) => bw.put(b)),
    ]);
    await tx.done;
  }

  /** De quién son los datos guardados en este celu. */
  async getOwner() {
    return ((await (await this.conn()).get('kv', 'owner')) as string | undefined) ?? null;
  }
  async setOwner(userId: string) {
    await (await this.conn()).put('kv', userId, 'owner');
  }

  async enqueue(op: OutboxOp) {
    await (await this.conn()).put('outbox', op);
  }
  async pendingOps() {
    return (await this.conn()).getAllFromIndex('outbox', 'byAt');
  }
  async removeOp(op: OutboxOp) {
    const db = await this.conn();
    // Solo si no cambió mientras se subía (si cambió, queda la versión nueva para el próximo intento).
    const tx = db.transaction('outbox', 'readwrite');
    const cur = await tx.store.get(op.key);
    if (cur && cur.at === op.at) await tx.store.delete(op.key);
    await tx.done;
  }
}
