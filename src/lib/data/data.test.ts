import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { IndexedDBRepository } from './indexeddb';
import { OWN_IMAGES } from '@/lib/domain/catalog';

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
  it('pone el dibujo propio a los ejercicios que wger trae sin foto', async () => {
    const repo = new IndexedDBRepository('t3');
    await repo.replaceCatalog(
      [
        {
          id: 'wger-1493',
          name: 'Bayesian Curl',
          muscle: 'brazos',
          equipment: 'polea',
          custom: false,
        },
        {
          id: 'wger-355',
          name: 'Jalón',
          muscle: 'espalda',
          equipment: 'maquina',
          custom: false,
          imageUrl: 'w.png',
        },
      ],
      '2026-12-14T00:00:00Z',
    );
    const byId = new Map((await repo.listExercises()).map((e) => [e.id, e]));
    expect(byId.get('wger-1493')?.imageUrl).toBe('/dibujos/bayesian-curl.svg');
    // Si wger ya trae foto, queda la de wger.
    expect(byId.get('wger-355')?.imageUrl).toBe('w.png');
  });
  it('todos los dibujos propios existen en public/', () => {
    for (const url of Object.values(OWN_IMAGES)) {
      expect(existsSync(new URL(`../../../public${url}`, import.meta.url))).toBe(true);
    }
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
