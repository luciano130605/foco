import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { navigate } from 'astro:transitions/client';
import { api, auth, repo } from '@/lib/data';
import type { SyncState } from '@/lib/data/synced';
import { migrateLegacyIds, syncExercises, type SyncResult } from '@/lib/data/sync';
import type {
  BodyWeightEntry,
  Exercise,
  Profile,
  Routine,
  Settings,
  WorkoutSession,
} from '@/lib/domain/types';

/**
 * Va a otra pantalla sin recargar la página (con la transición de Astro).
 * `replace`: no deja la pantalla actual en el historial (redirecciones).
 */
export const go = (path: string, opts: { replace?: boolean } = {}) =>
  void navigate(path, opts.replace ? { history: 'replace' } : {});

/** Datos que usan casi todas las pantallas con sesión iniciada. */
export interface AppData {
  profile: Profile;
  routine: Routine;
  sessions: WorkoutSession[];
  exercises: Exercise[];
  settings: Settings;
  bodyweight: BodyWeightEntry[];
}

/*
 * Copia en memoria de lo último que se leyó. Con la navegación sin recarga, el JS sigue vivo
 * entre pantallas: la pantalla nueva se pinta al toque con esta copia en vez de volver a leer
 * todo IndexedDB (y ordenar ~1000 ejercicios). Cualquier cambio en los datos la descarta.
 */
let cache: AppData | null = null;
let generation = 0;
repo.onChange(() => {
  cache = null;
  generation++;
});
let migrated = false;
let lastBackground = 0;
const BACKGROUND_EVERY_MS = 60_000;

/**
 * Carga todo y redirige si falta algo: sin sesión → bienvenida,
 * sin perfil o rutina → onboarding.
 */
export function useAppData() {
  const [data, setData] = useState<AppData | null>(null);

  const load = useCallback(async () => {
    const user = await auth.currentUser();
    if (!user) return go('/bienvenida', { replace: true });
    if (!migrated) {
      await migrateLegacyIds(repo);
      migrated = true;
    }
    const gen = generation;
    const [profile, routine, sessions, exercises, settings, bodyweight] = await Promise.all([
      repo.getProfile(),
      repo.getRoutine(),
      repo.listSessions(),
      repo.listExercises(),
      repo.getSettings(),
      repo.listBodyWeight(),
    ]);
    if (!profile || profile.heightCm === 0) return go('/onboarding/datos', { replace: true });
    if (!routine) return go('/onboarding/semana', { replace: true });
    const fresh: AppData = { profile, routine, sessions, exercises, settings, bodyweight };
    // Si algo cambió mientras se leía, no se guarda la copia (podría estar a medias).
    if (gen === generation) cache = fresh;
    setData(fresh);
  }, []);

  // Antes de que se vea la pantalla: si ya hay copia, se usa (sin el "…" de cargando).
  useLayoutEffect(() => {
    if (cache) setData(cache);
  }, []);

  useEffect(() => {
    // En segundo plano: sube lo pendiente, baja lo cargado desde otro celu
    // y actualiza la lista de ejercicios. Si algo cambió, recarga.
    // Como máximo una vez por minuto, no en cada cambio de pantalla.
    const background = async () => {
      if (Date.now() - lastBackground < BACKGROUND_EVERY_MS) return;
      lastBackground = Date.now();
      const pulled = await repo.pull();
      if (repo.state === 'sesion-vencida') return sessionExpired();
      const synced = (await syncExercises(repo)).status === 'actualizado';
      if (pulled || synced) await load();
    };
    if (cache) void background();
    else void load().then(background);
  }, [load]);

  return { data, reload: load };
}

/** El token venció: los datos quedan en el celu y se suben al volver a entrar. */
function sessionExpired() {
  api.setSession(null);
  go('/ingresar?vencida', { replace: true });
}

/** Si hay cambios sin subir al servidor. */
export function useSyncState() {
  const [state, setState] = useState<SyncState>(repo.state);
  const [pending, setPending] = useState(0);
  useEffect(() => {
    const update = async (s: SyncState) => {
      setState(s);
      setPending(await repo.pendingCount());
    };
    void update(repo.state);
    void repo.flush().then(update);
    const off = repo.onState((s) => void update(s));
    return () => void off();
  }, []);
  return { state, pending, retry: () => void repo.flush() };
}

/** Estado de la lista de ejercicios bajada de wger, con botón para actualizar. */
export function useExerciseSync(onUpdated: () => void) {
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void repo.getCatalogSyncedAt().then(setSyncedAt);
  }, []);

  async function run(force: boolean) {
    setError(null);
    setProgress({ done: 0, total: 0 });
    const r: SyncResult = await syncExercises(repo, {
      force,
      onProgress: (done, total) => setProgress({ done, total }),
    });
    setProgress(null);
    if (r.status === 'error') setError('No se pudo actualizar. ¿Tenés internet?');
    else setSyncedAt(r.syncedAt);
    if (r.status === 'actualizado') onUpdated();
  }

  return { syncedAt, progress, error, refresh: () => run(true) };
}

/** Lee un parámetro de la URL (las páginas son estáticas). */
export function useQueryParam(name: string): string | null {
  const [value, setValue] = useState<string | null>(null);
  // useLayoutEffect: se lee antes de pintar, así la pantalla no muestra "cargando" un instante.
  useLayoutEffect(() => setValue(new URLSearchParams(location.search).get(name)), [name]);
  return value;
}

/** Cambia el color de fondo de la página (para pantallas que cambian de color). */
export function usePageColor(hex: string) {
  useEffect(() => {
    document.body.style.backgroundColor = hex;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', hex);
  }, [hex]);
}

export const COLORS = {
  senal: '#ffd43b',
  fuego: '#ff5a36',
  tinta: '#111111',
  tiza: '#f4f4f0',
} as const;

export const latestWeight = (entries: readonly BodyWeightEntry[]): number | null =>
  [...entries].sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.kg ?? null;
