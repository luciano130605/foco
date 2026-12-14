import { describe, expect, it } from 'vitest';
import { activeMinutes, estimateKcal, weightOn } from './calories';
import type { WorkoutSession } from './types';

const base: WorkoutSession = {
  id: '11111111-1111-4111-8111-111111111111',
  date: '2026-12-14',
  dayName: 'Empuje',
  focus: 'Pecho y hombros',
  plan: [{ exerciseId: 'wger-1', sets: 3, reps: 8 }],
  sets: [{ exerciseId: 'wger-1', weightKg: 40, reps: 8, doneAt: '2026-12-14T15:30:00.000Z' }],
  startedAt: '2026-12-14T14:30:00.000Z',
  finishedAt: '2026-12-14T15:31:00.000Z',
};

describe('calorías', () => {
  it('1 h a 65 kg ≈ 230 kcal', () => {
    // 61 min × 3,5 × 65 / 60 = 231,3 → 230
    expect(estimateKcal(base, [{ date: '2026-12-01', kg: 65 }])).toBe(230);
  });

  it('no cuenta el tiempo después de la última serie', () => {
    const late = { ...base, finishedAt: '2026-12-14T18:00:00.000Z' };
    expect(activeMinutes(late)).toBe(63);
  });

  it('tiene tope de 3 h', () => {
    const long = {
      ...base,
      sets: [{ ...base.sets[0]!, doneAt: '2026-12-14T19:00:00.000Z' }],
      finishedAt: '2026-12-14T19:00:00.000Z',
    };
    expect(activeMinutes(long)).toBe(180);
  });

  it('sin peso corporal o sin series no estima', () => {
    expect(estimateKcal(base, [])).toBeNull();
    expect(estimateKcal({ ...base, sets: [] }, [{ date: '2026-12-01', kg: 65 }])).toBeNull();
    expect(estimateKcal({ ...base, finishedAt: null }, [{ date: '2026-12-01', kg: 65 }])).toBeNull();
  });

  it('usa el peso de ese día', () => {
    const w = [
      { date: '2026-11-01', kg: 70 },
      { date: '2026-12-10', kg: 65 },
      { date: '2026-12-20', kg: 60 },
    ];
    expect(weightOn('2026-12-14', w)).toBe(65);
    expect(weightOn('2026-10-01', w)).toBe(70);
  });
});
