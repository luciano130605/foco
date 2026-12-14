import { addDays, fromISODate, toISODate } from './dates';
import { bestSet, finishedSessions, setsOf } from './stats';
import type { Equipment, Exercise, PlannedExercise, WorkoutSession } from './types';

/**
 * Cuándo toca subir el peso de un ejercicio, y cuánto.
 *
 * Criterio de Luciano: las repeticiones no se suben nunca; el peso, más o menos una vez por mes,
 * y menos seguido en un ejercicio pesado si ya mueve buen peso. Por eso:
 *  - accesorios (curls, extensiones, elevaciones, máquinas de aislamiento): cada 4 semanas;
 *  - compuestos (press, remo, jalón, sentadilla…): cada 6 semanas;
 *  - compuestos pesados con buen peso para su peso corporal: cada 8 semanas.
 * Además tiene que haber completado todas las series con las reps del plan la última vez,
 * y el reloj arranca con lo que está anotado en Foco: sin historial no avisa nada.
 */

export type Kind = 'accesorio' | 'compuesto' | 'pesado';

export const WEEKS: Record<Kind, number> = { accesorio: 4, compuesto: 6, pesado: 8 };
/** Mínimo de entrenos con ese peso para avisar (que no salte con un solo dato). */
export const MIN_SESSIONS = 3;
/** Si hace más de esto que no lo hacés, primero hay que volver a agarrarle la mano. */
export const MAX_GAP_DAYS = 21;

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

const ACCESSORY = [
  'curl',
  'extension',
  'elevacion',
  'apertura',
  'a la cara',
  'face pull',
  'encogimiento',
  'crunch',
  'plancha',
  'pantorrilla',
  'gemelo',
  'pajaro',
  'cruce',
  'patada',
  'abduc',
  'aduc',
  'pullover',
  'fly',
];

/**
 * Compuestos pesados y, para cada uno, desde qué peso (veces tu peso corporal) se considera
 * "buen peso". Con eso se espera más antes de subir.
 */
const HEAVY: { words: string[]; ratio: number }[] = [
  { words: ['peso muerto', 'deadlift'], ratio: 1.25 },
  { words: ['sentadilla', 'squat', 'hack'], ratio: 1 },
  { words: ['prensa', 'leg press'], ratio: 2 },
  { words: ['hip thrust', 'empuje de cadera'], ratio: 1.25 },
  { words: ['press de banca', 'press banca', 'bench press'], ratio: 0.75 },
  { words: ['press militar', 'press de hombros', 'overhead press'], ratio: 0.5 },
];

const COMPOUND = [
  'press',
  'remo',
  'jalon',
  'dominada',
  'fondo',
  'zancada',
  'estocada',
  'bulgara',
  'peso muerto',
  'sentadilla',
  'prensa',
  'hip thrust',
  'row',
  'pulldown',
];

/** Tipo de ejercicio según el nombre (y peso corporal para saber si ya es "buen peso"). */
export function kindOf(
  ex: Pick<Exercise, 'name' | 'equipment'>,
  weightKg: number,
  bodyKg: number | null,
): Kind {
  const n = norm(ex.name);
  if (ACCESSORY.some((w) => n.includes(w))) return 'accesorio';
  const heavy = HEAVY.find((h) => h.words.some((w) => n.includes(w)));
  // Con mancuernas el peso es por mano: no se compara con el peso corporal.
  const perHand = ex.equipment === 'mancuernas' || ex.equipment === 'kettlebell';
  if (heavy && !perHand && bodyKg && weightKg >= heavy.ratio * bodyKg) return 'pesado';
  if (heavy || COMPOUND.some((w) => n.includes(w))) return 'compuesto';
  return 'accesorio';
}

const LOWER = ['sentadilla', 'peso muerto', 'prensa', 'hip thrust', 'squat', 'deadlift', 'hack'];

/** Cuánto subir: el escalón más chico que se consigue con ese equipo. */
export function stepFor(
  ex: Pick<Exercise, 'name' | 'equipment'>,
  kind: Kind,
): number | null {
  const n = norm(ex.name);
  const lower = kind !== 'accesorio' && LOWER.some((w) => n.includes(w));
  const press = n.includes('prensa') || n.includes('leg press');
  const byEquipment: Record<Equipment, number | null> = {
    barra: lower ? 5 : 2.5,
    mancuernas: 2.5,
    maquina: press ? 10 : 5,
    polea: kind === 'accesorio' ? 2.5 : 5,
    kettlebell: 4,
    cuerpo: null,
    banda: null,
    pelota: null,
  };
  return byEquipment[ex.equipment];
}

export type Advice =
  /** Ya toca: hace `weeks` semanas con `from` y completaste todo. */
  | { status: 'subir'; from: number; to: number; weeks: number; kind: Kind }
  /** Pasó el tiempo, pero la última vez no completaste las series con las reps del plan. */
  | { status: 'casi'; from: number; to: number; weeks: number; kind: Kind }
  /** Todavía no: desde `due` (YYYY-MM-DD) toca subir a `to`. */
  | { status: 'esperar'; from: number; to: number; due: string; kind: Kind };

const DAY = 86_400_000;
const daysBetween = (a: string, b: string) =>
  Math.round((fromISODate(b).getTime() - fromISODate(a).getTime()) / DAY);

/**
 * Consejo para un ejercicio. null si no hay datos suficientes o no aplica (peso corporal,
 * banda…). `history` son tus entrenos (sin el que estás haciendo ahora).
 */
export function progressionAdvice(
  ex: Pick<Exercise, 'id' | 'name' | 'equipment'>,
  planned: Pick<PlannedExercise, 'sets' | 'reps'>,
  history: readonly WorkoutSession[],
  bodyKg: number | null,
  today: Date,
): Advice | null {
  const done = finishedSessions(history)
    .map((s) => ({ date: s.date, sets: setsOf(ex.id, s) }))
    .filter((s) => s.sets.length > 0);
  const last = done.at(-1);
  if (!last) return null;
  const from = bestSet(last.sets)!.weightKg;
  if (from <= 0) return null;

  const kind = kindOf(ex, from, bodyKg);
  const step = stepFor(ex, kind);
  if (step === null) return null;

  // Desde cuándo venís con este peso: los entrenos seguidos (del último para atrás) con
  // ese peso o más. El primero con menos marca la última vez que subiste.
  let i = done.length - 1;
  while (i > 0 && bestSet(done[i - 1]!.sets)!.weightKg >= from) i--;
  const since = done[i]!.date;
  const sessionsAtWeight = done.length - i;

  const todayISO = toISODate(today);
  const to = from + step;
  const weeksNeeded = WEEKS[kind];
  const due = toISODate(addDays(fromISODate(since), weeksNeeded * 7));
  if (todayISO < due || sessionsAtWeight < MIN_SESSIONS) {
    return { status: 'esperar', from, to, due, kind };
  }
  if (daysBetween(last.date, todayISO) > MAX_GAP_DAYS) return null;

  const weeks = Math.floor(daysBetween(since, todayISO) / 7);
  const top = last.sets.filter((s) => s.weightKg >= from);
  const complete =
    top.length >= planned.sets &&
    (planned.reps === null || top.every((s) => s.reps >= planned.reps!));
  return { status: complete ? 'subir' : 'casi', from, to, weeks, kind };
}

/**
 * Peso para arrancar la primera serie: el de la última vez, o el nuevo si ya te toca subir.
 * Las reps no se suben solas.
 */
export function startingWeight(last: number | null, advice: Advice | null): number | null {
  if (advice?.status === 'subir') return advice.to;
  return last;
}
