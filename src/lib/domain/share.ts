import type { Exercise, Routine, RoutineDay, Weekday } from './types';

/** Ejercicio dentro de una rutina compartida: lo justo para mostrarlo e importarlo. */
export type SharedExercise = Pick<Exercise, 'id' | 'name' | 'muscle' | 'equipment' | 'custom'> & {
  imageUrl?: string | undefined;
};

/** Lo que se sube para crear el link. */
export interface ShareDraft {
  title: string;
  days: RoutineDay[];
  exercises: SharedExercise[];
}

/** Lo que devuelve el link (cualquiera lo puede ver). */
export interface SharedRoutine extends ShareDraft {
  id: string;
  createdAt: string;
}

/** Un link de la lista "Links que compartiste". */
export interface ShareSummary {
  id: string;
  title: string;
  createdAt: string;
  days: number;
}

/** Las fotos se comparten solo si son de wger (el servidor rechaza otras). */
const WGER_PHOTO = /^https:\/\/wger\.de\//;

/** Arma lo que se comparte: una copia de los días elegidos y sus ejercicios. */
export function buildShare(
  routine: Routine,
  exercises: readonly Exercise[],
  weekdays: readonly Weekday[],
  title: string,
): ShareDraft {
  const days = routine.days
    .filter((d) => weekdays.includes(d.weekday))
    .sort((a, b) => a.weekday - b.weekday)
    .map((d) => ({ ...d, exercises: d.exercises.map((e) => ({ ...e })) }));
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const used = [...new Set(days.flatMap((d) => d.exercises.map((e) => e.exerciseId)))];
  const shared = used.map((id): SharedExercise => {
    const e = byId.get(id);
    // Si no está en la lista (raro), va con el id como nombre para no romper el link.
    if (!e) return { id, name: id, muscle: 'pecho', equipment: 'maquina', custom: id.startsWith('mio-') };
    return {
      id: e.id,
      name: e.name.slice(0, 80),
      muscle: e.muscle,
      equipment: e.equipment,
      custom: e.custom,
      ...(e.imageUrl && WGER_PHOTO.test(e.imageUrl) ? { imageUrl: e.imageUrl } : {}),
    };
  });
  return { title: title.trim().slice(0, 60) || 'Rutina', days, exercises: shared };
}

/**
 * Saca el código de un link de Foco (…/r?c=CODIGO) o del código pegado solo.
 * Devuelve null si no parece un link de Foco.
 */
export function shareIdFrom(text: string): string | null {
  const t = text.trim();
  if (/^[A-Za-z0-9]{10}$/.test(t)) return t;
  const m = t.match(/[?&]c=([A-Za-z0-9]{10})(?![A-Za-z0-9])/);
  return m ? m[1]! : null;
}

export const shareUrl = (origin: string, id: string) => `${origin}/r?c=${id}`;

export type ImportMode = 'reemplazar' | 'sumar';

/**
 * Cómo queda la rutina después de importar.
 * - reemplazar: la semana pasa a ser la compartida.
 * - sumar: se agregan los días compartidos; si un día ya tenía entreno, se reemplaza ese día.
 * `moveTo`: si se comparte un solo día, a qué día de la semana va.
 */
export function applyImport(
  mine: Routine | null,
  incoming: readonly RoutineDay[],
  mode: ImportMode,
  moveTo?: Weekday,
): Routine {
  const copy = incoming.map((d) => ({
    ...d,
    ...(incoming.length === 1 && moveTo !== undefined ? { weekday: moveTo } : {}),
    exercises: d.exercises.map((e) => ({ ...e })),
  }));
  const kept =
    mode === 'reemplazar' || !mine
      ? []
      : mine.days.filter((d) => !copy.some((x) => x.weekday === d.weekday));
  return { days: [...kept, ...copy].sort((a, b) => a.weekday - b.weekday) };
}

/** Qué días propios se pierden al importar (para avisar antes). */
export function replacedDays(
  mine: Routine | null,
  incoming: readonly RoutineDay[],
  mode: ImportMode,
  moveTo?: Weekday,
): RoutineDay[] {
  if (!mine) return [];
  if (mode === 'reemplazar') return mine.days;
  const target = new Set(
    incoming.length === 1 && moveTo !== undefined ? [moveTo] : incoming.map((d) => d.weekday),
  );
  return mine.days.filter((d) => target.has(d.weekday));
}
