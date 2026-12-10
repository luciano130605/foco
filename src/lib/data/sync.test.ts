import { describe, expect, it, vi } from 'vitest';
import { IndexedDBRepository } from './indexeddb';
import { syncExercises } from './sync';
import { WGER_URL } from './wger-api';

const page = (ids: number[], next: string | null) => ({
  count: 3,
  next,
  results: ids.map((id) => ({
    id,
    category: { id: 9 },
    equipment: [],
    images: [],
    translations: [{ language: 4, name: `Ejercicio ${id}`, description: '' }],
  })),
});

function fakeFetch() {
  return vi.fn(async (url: string | URL | Request) => {
    const u = String(url);
    const body = u === WGER_URL ? page([1, 2], 'https://wger.de/p2') : page([3], null);
    return new Response(JSON.stringify(body), { status: 200 });
  });
}

describe('syncExercises', () => {
  it('baja todas las páginas, guarda y no vuelve a bajar si está al día', async () => {
    const repo = new IndexedDBRepository('s1');
    const fetch = fakeFetch();
    const progress: number[] = [];
    const now = new Date('2026-12-10T12:00:00Z');
    const r = await syncExercises(repo, { fetch, now, onProgress: (d) => progress.push(d) });
    expect(r).toMatchObject({ status: 'actualizado', count: 3 });
    expect(progress).toEqual([2, 3]);
    expect((await repo.listExercises()).some((e) => e.id === 'wger-3')).toBe(true);

    expect((await syncExercises(repo, { fetch, now })).status).toBe('al-dia');
    expect(fetch).toHaveBeenCalledTimes(2);

    const later = new Date('2027-01-20T12:00:00Z');
    expect((await syncExercises(repo, { fetch, now: later })).status).toBe('actualizado');
  });

  it('si falla la red, devuelve error y deja lo que había', async () => {
    const repo = new IndexedDBRepository('s2');
    const r = await syncExercises(repo, {
      fetch: async () => {
        throw new TypeError('offline');
      },
    });
    expect(r.status).toBe('error');
    expect((await repo.listExercises()).length).toBeGreaterThan(10);
  });

  it('pasa los ids viejos de la rutina y los entrenos a wger', async () => {
    const repo = new IndexedDBRepository('s3');
    await repo.saveRoutine({
      days: [
        {
          weekday: 0,
          name: 'E',
          focus: '',
          exercises: [{ exerciseId: 'press-banca', sets: 4, reps: 8 }],
        },
      ],
    });
    await repo.saveSession({
      id: 'a',
      date: '2026-12-01',
      dayName: 'E',
      focus: '',
      plan: [{ exerciseId: 'press-banca', sets: 4, reps: 8 }],
      sets: [{ exerciseId: 'press-banca', weightKg: 50, reps: 8, doneAt: 'x' }],
      startedAt: '1',
      finishedAt: '2',
    });
    await syncExercises(repo, { fetch: fakeFetch(), force: true });
    expect((await repo.getRoutine())?.days[0]?.exercises[0]?.exerciseId).toBe('wger-73');
    expect((await repo.getSession('a'))?.sets[0]?.exerciseId).toBe('wger-73');
  });
});
