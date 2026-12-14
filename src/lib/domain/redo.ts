import { toISODate } from './dates';
import type { Routine, WorkoutSession } from './types';

/**
 * Entreno nuevo para rehacer uno ya terminado. Usa el día de la rutina con el mismo nombre
 * (por si la cambiaste) o, si ya no existe, el plan del entreno anterior.
 * El anterior no se toca: se borra recién cuando terminás este (ver `replaces`).
 */
export function redoSession(
  old: WorkoutSession,
  routine: Routine,
  now: Date,
  id: string,
): WorkoutSession {
  const day = routine.days.find((d) => d.name === old.dayName);
  return {
    id,
    date: toISODate(now),
    dayName: day?.name ?? old.dayName,
    focus: day?.focus ?? old.focus,
    plan: (day?.exercises ?? old.plan).map((e) => ({ ...e })),
    sets: [],
    startedAt: now.toISOString(),
    finishedAt: null,
    replaces: old.id,
  };
}

/** Historial sin el entreno que se está rehaciendo (para sugerir pesos y contar récords). */
export function withoutReplaced(
  sessions: readonly WorkoutSession[],
  session: WorkoutSession | null | undefined,
): readonly WorkoutSession[] {
  const replaced = session?.replaces;
  return replaced ? sessions.filter((s) => s.id !== replaced) : sessions;
}
