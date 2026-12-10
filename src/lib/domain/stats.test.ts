import { describe, expect, it } from 'vitest';
import type { Routine, SetLog, WorkoutSession } from './types';
import {
  bestSet,
  estimated1RM,
  lastPerformance,
  newRecords,
  personalBests,
  streakWeeks,
  suggestWeight,
  volume,
  weekStatus,
} from './stats';

const set = (exerciseId: string, weightKg: number, reps: number): SetLog => ({
  exerciseId,
  weightKg,
  reps,
  doneAt: '2026-12-01T18:00:00.000Z',
});

let n = 0;
const session = (date: string, sets: SetLog[], finished = true): WorkoutSession => ({
  id: `s${++n}`,
  date,
  dayName: 'Empuje',
  focus: '',
  plan: [],
  sets,
  startedAt: `${date}T18:00:00.000Z`,
  finishedAt: finished ? `${date}T19:00:00.000Z` : null,
});

describe('volumen y mejores series', () => {
  it('suma peso × reps', () => {
    expect(volume([set('a', 50, 8), set('a', 52.5, 6)])).toBe(715);
  });
  it('elige más peso y, si empata, más reps', () => {
    expect(bestSet([set('a', 50, 8), set('a', 55, 3), set('a', 55, 5)])).toMatchObject({
      weightKg: 55,
      reps: 5,
    });
    expect(bestSet([])).toBeUndefined();
  });
  it('estima el 1RM con Epley', () => {
    expect(estimated1RM(60, 1)).toBe(60);
    expect(estimated1RM(60, 10)).toBe(80);
  });
});

describe('sugerencia de peso', () => {
  it('sube 2,5 si completó todas las series', () => {
    const last = [set('a', 50, 8), set('a', 50, 8), set('a', 50, 8), set('a', 50, 8)];
    expect(suggestWeight(last, 4, 8)).toBe(52.5);
  });
  it('repite si le faltó alguna rep', () => {
    const last = [set('a', 50, 8), set('a', 50, 8), set('a', 50, 7), set('a', 50, 8)];
    expect(suggestWeight(last, 4, 8)).toBe(50);
  });
  it('sin historial no sugiere', () => {
    expect(suggestWeight([], 4, 8)).toBeNull();
  });
});

describe('historial', () => {
  const a = session('2026-12-01', [set('banca', 50, 8)]);
  const b = session('2026-12-03', [set('banca', 52.5, 8)]);
  const open = session('2026-12-05', [set('banca', 60, 8)], false);

  it('toma la última sesión terminada', () => {
    expect(lastPerformance('banca', [a, b, open])).toEqual([set('banca', 52.5, 8)]);
    expect(lastPerformance('banca', [a, b], b.id)).toEqual([set('banca', 50, 8)]);
  });
  it('detecta récords contra sesiones anteriores', () => {
    const c = session('2026-12-08', [set('banca', 55, 5), set('sentadilla', 70, 5)]);
    const r = newRecords(c, [a, b, c]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ exerciseId: 'banca', previous: { weightKg: 52.5 } });
  });
  it('arma los récords personales', () => {
    expect(personalBests([a, b, open]).get('banca')?.weightKg).toBe(52.5);
  });
});

describe('semana y racha', () => {
  const routine: Routine = {
    days: [0, 1, 2, 3, 4].map((weekday) => ({
      weekday: weekday as 0,
      name: 'X',
      focus: '',
      exercises: [],
    })),
  };
  // Jueves 10/12/2026
  const today = new Date(2026, 11, 10);

  it('marca hechos, hoy, perdidos y descanso', () => {
    const s = [session('2026-12-07', []), session('2026-12-09', [])];
    expect(weekStatus(routine, s, today)).toEqual([
      'hecho',
      'perdido',
      'hecho',
      'hoy',
      'pendiente',
      'descanso',
      'descanso',
    ]);
  });
  it('cuenta semanas seguidas', () => {
    const s = [session('2026-12-07', []), session('2026-12-02', []), session('2026-11-24', [])];
    expect(streakWeeks(s, today)).toBe(3);
    expect(streakWeeks([session('2026-12-02', [])], today)).toBe(1);
    expect(streakWeeks([], today)).toBe(0);
  });
});
