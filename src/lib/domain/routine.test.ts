import { describe, expect, it } from 'vitest';
import { FALLBACK_EXERCISES } from './catalog';
import { buildRoutine, estimatedMinutes, totalSets } from './routine';

describe('buildRoutine', () => {
  it.each([3, 4, 5, 6])('arma %i días', (n) => {
    const r = buildRoutine(n);
    expect(r.days).toHaveLength(n);
    expect(new Set(r.days.map((d) => d.weekday)).size).toBe(n);
  });
  it('usa ejercicios que vienen con la app', () => {
    const ids = new Set(FALLBACK_EXERCISES.map((e) => e.id));
    for (const d of buildRoutine(6).days)
      for (const e of d.exercises) expect(ids).toContain(e.exerciseId);
  });
  it('cada día se puede editar sin tocar los otros', () => {
    const r = buildRoutine(4);
    r.days[0]!.exercises[0]!.sets = 99;
    expect(r.days[3]!.exercises[0]!.sets).toBe(4);
  });
  it('rechaza cantidades raras', () => {
    expect(() => buildRoutine(2)).toThrow();
  });
  it('calcula series y minutos', () => {
    const empuje = buildRoutine(5).days[0]!;
    expect(totalSets(empuje)).toBe(20);
    expect(estimatedMinutes(empuje)).toBe(50);
  });
});
