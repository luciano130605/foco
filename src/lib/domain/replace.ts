import type { Exercise, MuscleGroup } from './types';
import { MUSCLE_LABEL } from './types';

/** Minúsculas y sin tildes, para que "biceps" encuentre "Bíceps". */
const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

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
  const skip = new Set([current.id, ...(opts.exclude ?? [])]);
  const q = plain(opts.query?.trim() ?? '');
  const muscle = opts.muscle === undefined ? current.muscle : opts.muscle;
  const rank = (e: Exercise) =>
    (e.muscle === current.muscle ? 0 : 2) + (e.equipment === current.equipment ? 0 : 1);
  return exercises
    .filter(
      (e) =>
        !skip.has(e.id) &&
        (!muscle || e.muscle === muscle) &&
        (!q || plain(e.name).includes(q) || plain(MUSCLE_LABEL[e.muscle]).includes(q)),
    )
    .map((e, i) => ({ e, i, r: rank(e) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.e);
}
