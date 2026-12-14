import { describe, expect, it } from 'vitest';
import { redoSession, withoutReplaced } from './redo';
import type { Routine, WorkoutSession } from './types';

const old: WorkoutSession = {
  id: '11111111-1111-4111-8111-111111111111',
  date: '2026-12-14',
  dayName: 'Empuje',
  focus: 'Pecho y hombros',
  plan: [{ exerciseId: 'wger-1', sets: 3, reps: 8 }],
  sets: [{ exerciseId: 'wger-1', weightKg: 40, reps: 8, doneAt: '2026-12-14T15:00:00.000Z' }],
  startedAt: '2026-12-14T14:30:00.000Z',
  finishedAt: '2026-12-14T15:30:00.000Z',
};

const routine: Routine = {
  days: [
    {
      weekday: 0,
      name: 'Empuje',
      focus: 'Pecho, hombros y tríceps',
      exercises: [
        { exerciseId: 'wger-1', sets: 4, reps: 8 },
        { exerciseId: 'wger-2', sets: 3, reps: 12 },
      ],
    },
  ],
} as Routine;

describe('redoSession', () => {
  const now = new Date(2026, 11, 14, 17, 0);

  it('arma un entreno vacío con el día actual de la rutina y apunta al anterior', () => {
    const s = redoSession(old, routine, now, 'nuevo');
    expect(s.id).toBe('nuevo');
    expect(s.replaces).toBe(old.id);
    expect(s.finishedAt).toBeNull();
    expect(s.sets).toEqual([]);
    expect(s.date).toBe('2026-12-14');
    expect(s.focus).toBe('Pecho, hombros y tríceps');
    expect(s.plan).toHaveLength(2);
    expect(s.plan[0]).not.toBe(routine.days[0]!.exercises[0]);
  });

  it('si el día ya no está en la rutina, repite el plan del anterior', () => {
    const s = redoSession(old, { days: [] }, now, 'nuevo');
    expect(s.dayName).toBe('Empuje');
    expect(s.plan).toEqual(old.plan);
  });
});

describe('withoutReplaced', () => {
  it('saca del historial el entreno que se rehace', () => {
    const redo = redoSession(old, routine, new Date(), 'nuevo');
    expect(withoutReplaced([old], redo)).toEqual([]);
    const { replaces: _, ...normal } = redo;
    expect(withoutReplaced([old], normal)).toEqual([old]);
    expect(withoutReplaced([old], null)).toEqual([old]);
  });
});
