import { LEGACY_IDS } from '@/lib/domain/catalog';
import type { FocoRepository } from './repository';
import { fetchWgerExercises } from './wger-api';

export const SYNC_EVERY_DAYS = 30;

export type SyncResult =
  | { status: 'al-dia'; syncedAt: string }
  | { status: 'actualizado'; syncedAt: string; count: number }
  | { status: 'error'; message: string };

let running: Promise<SyncResult> | null = null;

/**
 * Baja la lista de ejercicios de wger si nunca se bajó o tiene más de 30 días.
 * Si no hay internet, la app sigue con lo que ya tenía guardado.
 */
export function syncExercises(
  repo: FocoRepository,
  opts: {
    force?: boolean;
    now?: Date;
    fetch?: typeof fetch;
    onProgress?: (done: number, total: number) => void;
  } = {},
): Promise<SyncResult> {
  running ??= (async (): Promise<SyncResult> => {
    const now = opts.now ?? new Date();
    const last = await repo.getCatalogSyncedAt();
    const fresh = last && now.getTime() - Date.parse(last) < SYNC_EVERY_DAYS * 86_400_000;
    if (fresh && !opts.force) return { status: 'al-dia', syncedAt: last };
    try {
      const exercises = await fetchWgerExercises({
        ...(opts.fetch ? { fetch: opts.fetch } : {}),
        ...(opts.onProgress ? { onProgress: opts.onProgress } : {}),
      });
      if (exercises.length === 0) throw new Error('La API no devolvió ejercicios.');
      const syncedAt = now.toISOString();
      await repo.replaceCatalog(exercises, syncedAt);
      await migrateLegacyIds(repo);
      return { status: 'actualizado', syncedAt, count: exercises.length };
    } catch (e) {
      return { status: 'error', message: e instanceof Error ? e.message : String(e) };
    }
  })().finally(() => {
    running = null;
  });
  return running;
}

/** Pasa rutinas y entrenos de la primera versión (ids propios) a los ids de wger. */
export async function migrateLegacyIds(repo: FocoRepository): Promise<void> {
  const map = (id: string) => LEGACY_IDS[id] ?? id;
  const routine = await repo.getRoutine();
  if (routine && routine.days.some((d) => d.exercises.some((e) => LEGACY_IDS[e.exerciseId]))) {
    await repo.saveRoutine({
      days: routine.days.map((d) => ({
        ...d,
        exercises: d.exercises.map((e) => ({ ...e, exerciseId: map(e.exerciseId) })),
      })),
    });
  }
  for (const s of await repo.listSessions()) {
    if (
      !s.sets.some((x) => LEGACY_IDS[x.exerciseId]) &&
      !s.plan.some((x) => LEGACY_IDS[x.exerciseId])
    )
      continue;
    await repo.saveSession({
      ...s,
      plan: s.plan.map((p) => ({ ...p, exerciseId: map(p.exerciseId) })),
      sets: s.sets.map((x) => ({ ...x, exerciseId: map(x.exerciseId) })),
    });
  }
}
