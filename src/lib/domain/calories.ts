import type { BodyWeightEntry, WorkoutSession } from './types';

/**
 * Estimación de calorías de un entreno de fuerza.
 *
 * kcal ≈ MET × peso corporal (kg) × horas.
 * MET 3,5 = entrenamiento con pesas de intensidad moderada, varios ejercicios, contando los
 * descansos (Compendio de Actividades Físicas). Es un promedio: no sabe tu pulso ni tu
 * intensidad real, así que siempre se muestra como aproximado.
 */
export const STRENGTH_MET = 3.5;

/** Si cerraste el entreno mucho después de la última serie, ese tiempo no cuenta. */
const AFTER_LAST_SET_MIN = 3;
/** Tope por si el entreno quedó abierto horas. */
const MAX_MIN = 180;

/** Minutos de entreno real: del arranque a la última serie (más un margen), con tope. */
export function activeMinutes(s: WorkoutSession): number {
  if (!s.finishedAt || s.sets.length === 0) return 0;
  const start = Date.parse(s.startedAt);
  const lastSet = Math.max(...s.sets.map((x) => Date.parse(x.doneAt)));
  const end = Math.min(Date.parse(s.finishedAt), lastSet + AFTER_LAST_SET_MIN * 60_000);
  const min = (end - start) / 60_000;
  if (!Number.isFinite(min) || min <= 0) return 0;
  return Math.min(MAX_MIN, min);
}

/** Peso corporal de ese día: la última medición hasta esa fecha, o la primera si no hay antes. */
export function weightOn(date: string, entries: readonly BodyWeightEntry[]): number | null {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  return sorted.findLast((e) => e.date <= date)?.kg ?? sorted[0]?.kg ?? null;
}

/** Calorías estimadas, redondeadas a 5. null si no hay peso corporal o el entreno no tiene tiempo. */
export function estimateKcal(
  s: WorkoutSession,
  bodyweight: readonly BodyWeightEntry[],
): number | null {
  const kgBody = weightOn(s.date, bodyweight);
  const min = activeMinutes(s);
  if (!kgBody || min <= 0) return null;
  const kcal = STRENGTH_MET * kgBody * (min / 60);
  return Math.max(5, Math.round(kcal / 5) * 5);
}
