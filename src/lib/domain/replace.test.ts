import { describe, expect, it } from 'vitest';
import { replacementsFor, searchExercises } from './replace';
import type { Exercise } from './types';

const ex = (
  id: string,
  name: string,
  muscle: Exercise['muscle'],
  equipment: Exercise['equipment'],
): Exercise => ({
  id,
  name,
  muscle,
  equipment,
  custom: false,
});

const CATALOG = [
  ex('a', 'Aperturas con mancuernas', 'pecho', 'mancuernas'),
  ex('b', 'Press banca', 'pecho', 'barra'),
  ex('c', 'Press inclinado con barra', 'pecho', 'barra'),
  ex('d', 'Remo con barra', 'espalda', 'barra'),
  ex('e', 'Curl de bíceps', 'brazos', 'mancuernas'),
  ex('f', 'Flexiones', 'pecho', 'cuerpo'),
];
const banca = CATALOG[1]!;

describe('replacementsFor', () => {
  it('sin buscar, propone el mismo músculo y primero el mismo equipo', () => {
    expect(replacementsFor(banca, CATALOG).map((e) => e.id)).toEqual(['c', 'a', 'f']);
  });
  it('no repite los que ya están en el día', () => {
    expect(replacementsFor(banca, CATALOG, { exclude: ['c'] }).map((e) => e.id)).toEqual([
      'a',
      'f',
    ]);
  });
  it('con todos los músculos, el mismo músculo va primero', () => {
    const ids = replacementsFor(banca, CATALOG, { muscle: null }).map((e) => e.id);
    expect(ids).toEqual(['c', 'a', 'f', 'd', 'e']);
  });
  it('busca sin importar tildes ni mayúsculas', () => {
    const ids = replacementsFor(banca, CATALOG, { muscle: null, query: 'BICEPS' }).map((e) => e.id);
    expect(ids).toEqual(['e']);
  });
  it('filtra por otro músculo', () => {
    expect(replacementsFor(banca, CATALOG, { muscle: 'espalda' }).map((e) => e.id)).toEqual(['d']);
  });
});

describe('searchExercises', () => {
  it('sin filtros devuelve todo menos lo excluido', () => {
    expect(searchExercises(CATALOG, { exclude: ['a'] }).map((e) => e.id)).toEqual([
      'b',
      'c',
      'd',
      'e',
      'f',
    ]);
  });
  it('combina músculo y texto', () => {
    expect(searchExercises(CATALOG, { muscle: 'pecho', query: 'press' }).map((e) => e.id)).toEqual([
      'b',
      'c',
    ]);
  });
});
