import { describe, expect, it } from 'vitest';
import { IndexedDBRepository } from './indexeddb';

describe('IndexedDBRepository', () => {
  it('mezcla catálogo con ejercicios propios', async () => {
    const repo = new IndexedDBRepository('t1');
    await repo.saveExercise({
      id: 'mio',
      name: 'Aaa propio',
      muscle: 'pecho',
      equipment: 'barra',
      custom: true,
    });
    const list = await repo.listExercises();
    expect(list[0]?.id).toBe('mio');
    expect(list.some((e) => e.id === 'wger-73')).toBe(true);
  });
  it('devuelve ajustes por defecto y la sesión activa', async () => {
    const repo = new IndexedDBRepository('t2');
    expect((await repo.getSettings()).defaultRestSec).toBe(120);
    await repo.saveSession({
      id: 'a',
      date: '2026-12-10',
      dayName: 'E',
      focus: '',
      plan: [],
      sets: [],
      startedAt: '1',
      finishedAt: '2',
    });
    await repo.saveSession({
      id: 'b',
      date: '2026-12-10',
      dayName: 'E',
      focus: '',
      plan: [],
      sets: [],
      startedAt: '3',
      finishedAt: null,
    });
    expect((await repo.getActiveSession())?.id).toBe('b');
    await repo.clearAll();
    expect(await repo.listSessions()).toEqual([]);
  });
});
