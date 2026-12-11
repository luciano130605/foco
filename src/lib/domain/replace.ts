import type { Exercise, MuscleGroup } from './types';
import { MUSCLE_LABEL } from './types';

/** Minúsculas y sin tildes, para que "biceps" encuentre "Bíceps". */
const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** Filtro común de los buscadores: músculo (null = todos) y texto sin tildes, sin los de `exclude`. */
export function searchExercises(
  exercises: readonly Exercise[],
  opts: { exclude?: readonly string[]; query?: string; muscle?: MuscleGroup | null } = {},
): Exercise[] {
  const skip = new Set(opts.exclude ?? []);
  const q = plain(opts.query?.trim() ?? '');
  return exercises.filter(
    (e) =>
      !skip.has(e.id) &&
      (!opts.muscle || e.muscle === opts.muscle) &&
      (!q || plain(e.name).includes(q) || plain(MUSCLE_LABEL[e.muscle]).includes(q)),
  );
}

/**
 * Ejercicios que pueden reemplazar a `current` en un día de la rutina.
 * - Sin búsqueda ni filtro: solo los del mismo músculo.
 * - `muscle: null` muestra todos los músculos.
 * - Siempre van primero los del mismo músculo y, dentro de esos, los del mismo equipo.
 * - No repite el ejercicio actual ni los que ya están en el día (`exclude`).
 */
export function replacementsFor(
  current: Exercise,
  exercises: readonly Exercise[],
  opts: { exclude?: readonly string[]; query?: string; muscle?: MuscleGroup | null } = {},
): Exercise[] {
  const muscle = opts.muscle === undefined ? current.muscle : opts.muscle;
  const rank = (e: Exercise) =>
    (e.muscle === current.muscle ? 0 : 2) + (e.equipment === current.equipment ? 0 : 1);
  return searchExercises(exercises, {
    query: opts.query ?? '',
    muscle,
    exclude: [current.id, ...(opts.exclude ?? [])],
  })
    .map((e, i) => ({ e, i, r: rank(e) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.e);
}
