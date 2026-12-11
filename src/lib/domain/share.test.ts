import { describe, expect, it } from 'vitest';
import { applyImport, buildShare, replacedDays, shareIdFrom, shareUrl } from './share';
import type { Exercise, Routine } from './types';

const exercises: Exercise[] = [
  {
    id: 'wger-73',
    name: 'Press de banca',
    muscle: 'pecho',
    equipment: 'barra',
    custom: false,
    imageUrl: 'https://wger.de/media/exercise-images/73/a.png',
    description: 'Largo texto',
  },
  { id: 'mio-1', name: 'Mi fondo', muscle: 'pecho', equipment: 'cuerpo', custom: true, imageUrl: 'https://otro.com/x.png' },
  { id: 'wger-615', name: 'Sentadilla', muscle: 'piernas', equipment: 'barra', custom: false },
];

const mine: Routine = {
  days: [
    { weekday: 0, name: 'Empuje', focus: 'Pecho', exercises: [{ exerciseId: 'wger-73', sets: 4, reps: 8 }] },
    { weekday: 2, name: 'Piernas', focus: 'Piernas', exercises: [{ exerciseId: 'wger-615', sets: 4, reps: 6 }] },
  ],
};

describe('buildShare', () => {
  it('copia solo los días elegidos y sus ejercicios, sin descripción ni fotos de afuera', () => {
    const r: Routine = {
      days: [...mine.days, { weekday: 4, name: 'Brazos', focus: '', exercises: [{ exerciseId: 'mio-1', sets: 3, reps: null }] }],
    };
    const s = buildShare(r, exercises, [4, 0], '  Rutina de Lu ');
    expect(s.title).toBe('Rutina de Lu');
    expect(s.days.map((d) => d.weekday)).toEqual([0, 4]);
    expect(s.exercises).toEqual([
      { id: 'wger-73', name: 'Press de banca', muscle: 'pecho', equipment: 'barra', custom: false, imageUrl: 'https://wger.de/media/exercise-images/73/a.png' },
      { id: 'mio-1', name: 'Mi fondo', muscle: 'pecho', equipment: 'cuerpo', custom: true },
    ]);
    // Es una copia: editar la rutina después no cambia lo compartido.
    r.days[0]!.exercises[0]!.sets = 99;
    expect(s.days[0]!.exercises[0]!.sets).toBe(4);
  });
});

describe('shareIdFrom', () => {
  it('lee el link de Foco o el código solo', () => {
    expect(shareIdFrom('https://foco.lucianodelapena.com/r?c=Ab3dEf7hJk')).toBe('Ab3dEf7hJk');
    expect(shareIdFrom('Mirá mi rutina: https://foco.lucianodelapena.com/r/?c=Ab3dEf7hJk&x=1')).toBe('Ab3dEf7hJk');
    expect(shareIdFrom(' Ab3dEf7hJk ')).toBe('Ab3dEf7hJk');
    expect(shareIdFrom('https://otra.com')).toBeNull();
    expect(shareIdFrom('https://foco.lucianodelapena.com/r?c=corto')).toBeNull();
    expect(shareUrl('https://foco.lucianodelapena.com', 'Ab3dEf7hJk')).toBe('https://foco.lucianodelapena.com/r?c=Ab3dEf7hJk');
  });
});

describe('applyImport', () => {
  const lunes = { weekday: 0 as const, name: 'Full body', focus: '', exercises: [{ exerciseId: 'wger-615', sets: 3, reps: 10 }] };
  const jueves = { weekday: 3 as const, name: 'Tirón', focus: '', exercises: [] };

  it('reemplaza toda la semana', () => {
    expect(applyImport(mine, [lunes, jueves], 'reemplazar').days.map((d) => d.name)).toEqual(['Full body', 'Tirón']);
    expect(replacedDays(mine, [lunes], 'reemplazar')).toHaveLength(2);
  });
  it('suma días y reemplaza solo los que coinciden', () => {
    const r = applyImport(mine, [lunes, jueves], 'sumar');
    expect(r.days.map((d) => [d.weekday, d.name])).toEqual([
      [0, 'Full body'],
      [2, 'Piernas'],
      [3, 'Tirón'],
    ]);
    expect(replacedDays(mine, [lunes, jueves], 'sumar').map((d) => d.name)).toEqual(['Empuje']);
  });
  it('un día solo se puede mover a otro día de la semana', () => {
    const r = applyImport(mine, [lunes], 'sumar', 5);
    expect(r.days.map((d) => [d.weekday, d.name])).toEqual([
      [0, 'Empuje'],
      [2, 'Piernas'],
      [5, 'Full body'],
    ]);
    expect(replacedDays(mine, [lunes], 'sumar', 2).map((d) => d.name)).toEqual(['Piernas']);
  });
  it('sin rutina propia, queda la compartida', () => {
    expect(applyImport(null, [jueves], 'sumar').days).toHaveLength(1);
  });
});
