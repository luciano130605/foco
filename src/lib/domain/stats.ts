import { addDays, fromISODate, startOfWeek, toISODate } from './dates';
import type { Routine, SetLog, WorkoutSession } from './types';

export const WEIGHT_STEP = 2.5;

export const volume = (sets: readonly SetLog[]): number =>
  sets.reduce((t, s) => t + s.weightKg * s.reps, 0);

/** 1RM estimado (fórmula de Epley). */
export const estimated1RM = (weightKg: number, reps: number): number =>
  reps <= 1 ? weightKg : weightKg * (1 + reps / 30);

/** Mejor serie: más peso; si empata, más repeticiones. */
export function bestSet(sets: readonly SetLog[]): SetLog | undefined {
  return sets.reduce<SetLog | undefined>((best, s) => {
    if (!best) return s;
    if (s.weightKg > best.weightKg) return s;
    if (s.weightKg === best.weightKg && s.reps > best.reps) return s;
    return best;
  }, undefined);
}

const finished = (sessions: readonly WorkoutSession[]) =>
  sessions
    .filter((s) => s.finishedAt !== null)
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));

export function setsOf(exerciseId: string, session: WorkoutSession): SetLog[] {
  return session.sets.filter((s) => s.exerciseId === exerciseId);
}

/** Series de la última sesión terminada que incluyó el ejercicio. */
export function lastPerformance(
  exerciseId: string,
  sessions: readonly WorkoutSession[],
  excludeId?: string,
): SetLog[] {
  const done = finished(sessions).filter((s) => s.id !== excludeId);
  for (let i = done.length - 1; i >= 0; i--) {
    const sets = setsOf(exerciseId, done[i]!);
    if (sets.length) return sets;
  }
  return [];
}

/**
 * Peso sugerido para la próxima vez: si la última vez completó todas las
 * series con las reps objetivo, sube un escalón; si no, repite el peso.
 */
export function suggestWeight(
  last: readonly SetLog[],
  plannedSets: number,
  targetReps: number | null,
): number | null {
  const best = bestSet(last);
  if (!best) return null;
  const top = last.filter((s) => s.weightKg === best.weightKg);
  const allHit =
    targetReps !== null && top.length >= plannedSets && top.every((s) => s.reps >= targetReps);
  return allHit ? best.weightKg + WEIGHT_STEP : best.weightKg;
}

export interface ExerciseRecord {
  exerciseId: string;
  previous: SetLog | undefined;
  current: SetLog;
}

/** Ejercicios de la sesión donde se superó la mejor serie histórica. */
export function newRecords(
  session: WorkoutSession,
  history: readonly WorkoutSession[],
): ExerciseRecord[] {
  const prior = finished(history).filter(
    (s) => s.id !== session.id && s.startedAt < session.startedAt,
  );
  const ids = [...new Set(session.sets.map((s) => s.exerciseId))];
  const out: ExerciseRecord[] = [];
  for (const id of ids) {
    const current = bestSet(setsOf(id, session));
    if (!current) continue;
    const previous = bestSet(prior.flatMap((s) => setsOf(id, s)));
    const beats =
      !previous ||
      current.weightKg > previous.weightKg ||
      (current.weightKg === previous.weightKg && current.reps > previous.reps);
    if (beats && previous) out.push({ exerciseId: id, previous, current });
  }
  return out;
}

/** Récord histórico (mejor serie) de cada ejercicio. */
export function personalBests(sessions: readonly WorkoutSession[]): Map<string, SetLog> {
  const map = new Map<string, SetLog>();
  for (const s of finished(sessions)) {
    for (const set of s.sets) {
      const cur = map.get(set.exerciseId);
      if (!cur || bestSet([cur, set]) === set) map.set(set.exerciseId, set);
    }
  }
  return map;
}

/** Semanas seguidas (contando la actual si ya entrenó) con al menos un entreno. */
export function streakWeeks(sessions: readonly WorkoutSession[], today: Date): number {
  const weeks = new Set(finished(sessions).map((s) => toISODate(startOfWeek(fromISODate(s.date)))));
  let cursor = startOfWeek(today);
  if (!weeks.has(toISODate(cursor))) cursor = addDays(cursor, -7);
  let n = 0;
  while (weeks.has(toISODate(cursor))) {
    n++;
    cursor = addDays(cursor, -7);
  }
  return n;
}

export type DayStatus = 'hecho' | 'hoy' | 'pendiente' | 'perdido' | 'descanso';

/** Estado de cada día de la semana actual (lunes a domingo). */
export function weekStatus(
  routine: Routine,
  sessions: readonly WorkoutSession[],
  today: Date,
): DayStatus[] {
  const monday = startOfWeek(today);
  const todayISO = toISODate(today);
  const doneDates = new Set(finished(sessions).map((s) => s.date));
  return Array.from({ length: 7 }, (_, i) => {
    const iso = toISODate(addDays(monday, i));
    const planned = routine.days.some((d) => d.weekday === i);
    if (doneDates.has(iso)) return 'hecho';
    if (!planned) return 'descanso';
    if (iso === todayISO) return 'hoy';
    return iso < todayISO ? 'perdido' : 'pendiente';
  });
}

/** Mejor serie de un ejercicio por sesión, en orden: para gráficos. */
export function exerciseTimeline(
  exerciseId: string,
  sessions: readonly WorkoutSession[],
): { date: string; best: SetLog }[] {
  return finished(sessions).flatMap((s) => {
    const best = bestSet(setsOf(exerciseId, s));
    return best ? [{ date: s.date, best }] : [];
  });
}

export function sessionMinutes(s: WorkoutSession): number {
  if (!s.finishedAt) return 0;
  return Math.max(1, Math.round((Date.parse(s.finishedAt) - Date.parse(s.startedAt)) / 60_000));
}

export function finishedSessions(sessions: readonly WorkoutSession[]): WorkoutSession[] {
  return finished(sessions);
}
