import type { PlannedExercise, Routine, RoutineDay, Weekday } from './types';

type Template = Omit<RoutineDay, 'weekday'>;

const p = (exerciseId: string, sets: number, reps: number | null): PlannedExercise => ({
  exerciseId,
  sets,
  reps,
});

export const TEMPLATES = {
  empuje: {
    name: 'Empuje',
    focus: 'Pecho, hombros y tríceps',
    exercises: [
      p('wger-73', 4, 8),
      p('wger-537', 3, 10),
      p('wger-566', 4, 8),
      p('wger-194', 3, null),
      p('wger-348', 3, 12),
      p('wger-1185', 3, 12),
    ],
  },
  tiron: {
    name: 'Tirón',
    focus: 'Espalda y bíceps',
    exercises: [
      p('wger-475', 4, 6),
      p('wger-83', 4, 8),
      p('wger-355', 3, 10),
      p('wger-1639', 3, 15),
      p('wger-92', 3, 10),
      p('wger-272', 3, 12),
    ],
  },
  piernas: {
    name: 'Piernas',
    focus: 'Cuádriceps, femorales y gemelos',
    exercises: [
      p('wger-615', 4, 6),
      p('wger-371', 3, 10),
      p('wger-507', 3, 8),
      p('wger-366', 3, 12),
      p('wger-622', 4, 15),
    ],
  },
} satisfies Record<string, Template>;

type Key = keyof typeof TEMPLATES;

/** Qué toca cada día según cuántos días por semana entrena. */
const SPLITS: Record<number, [Weekday, Key][]> = {
  3: [
    [0, 'empuje'],
    [2, 'tiron'],
    [4, 'piernas'],
  ],
  4: [
    [0, 'empuje'],
    [1, 'tiron'],
    [3, 'piernas'],
    [4, 'empuje'],
  ],
  5: [
    [0, 'empuje'],
    [1, 'tiron'],
    [2, 'piernas'],
    [3, 'empuje'],
    [4, 'tiron'],
  ],
  6: [
    [0, 'empuje'],
    [1, 'tiron'],
    [2, 'piernas'],
    [3, 'empuje'],
    [4, 'tiron'],
    [5, 'piernas'],
  ],
};

export const DAY_OPTIONS = [3, 4, 5, 6] as const;

/** Arma una rutina empuje / tirón / piernas para 3 a 6 días. */
export function buildRoutine(daysPerWeek: number): Routine {
  const split = SPLITS[daysPerWeek];
  if (!split) throw new Error(`Cantidad de días no soportada: ${daysPerWeek}`);
  return {
    days: split.map(([weekday, key]) => {
      const t = TEMPLATES[key];
      // Copia profunda: cada día se edita por separado.
      return {
        weekday,
        name: t.name,
        focus: t.focus,
        exercises: t.exercises.map((x) => ({ ...x })),
      };
    }),
  };
}

export function dayFor(routine: Routine, weekday: Weekday): RoutineDay | undefined {
  return routine.days.find((d) => d.weekday === weekday);
}

export function totalSets(day: RoutineDay): number {
  return day.exercises.reduce((n, e) => n + e.sets, 0);
}

/** Estimación simple: ~2,5 min por serie (serie + descanso). */
export function estimatedMinutes(day: RoutineDay): number {
  return Math.round((totalSets(day) * 2.5) / 5) * 5;
}
