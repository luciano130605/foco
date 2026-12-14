import { describe, expect, it } from 'vitest';
import type { Exercise, SetLog, WorkoutSession } from './types';
import { kindOf, progressionAdvice, startingWeight, stepFor } from './progression';
import { addDays, toISODate } from './dates';

const ex = (name: string, equipment: Exercise['equipment'], id = 'x'): Exercise => ({
  id,
  name,
  muscle: 'espalda',
  equipment,
  custom: false,
});

const sets = (id: string, kg: number, reps: number[]): SetLog[] =>
  reps.map((r) => ({ exerciseId: id, weightKg: kg, reps: r, doneAt: '2026-12-01T18:00:00Z' }));

let n = 0;
const session = (date: string, s: SetLog[]): WorkoutSession => ({
  id: `s${++n}`,
  date,
  dayName: 'Lunes',
  focus: '',
  plan: [],
  sets: s,
  startedAt: `${date}T18:00:00.000Z`,
  finishedAt: `${date}T19:00:00.000Z`,
});

/** Un entreno por semana con el mismo peso, desde `start`. */
const weekly = (id: string, start: string, weeks: number, kg: number, reps = [8, 8, 8]) =>
  Array.from({ length: weeks }, (_, i) => {
    const iso = toISODate(addDays(new Date(`${start}T12:00:00`), i * 7));
    return session(iso, sets(id, kg, reps));
  });

const plan = { sets: 3, reps: 8 };

describe('tipo de ejercicio', () => {
  it('reconoce accesorios aunque digan jalón o press', () => {
    expect(kindOf(ex('Jalón a la Cara', 'polea'), 20, 65)).toBe('accesorio');
    expect(kindOf(ex('Curl de biceps con barra Z', 'barra'), 20, 65)).toBe('accesorio');
    expect(kindOf(ex('Elevación de Pantorrillas en Hack', 'maquina'), 80, 65)).toBe('accesorio');
    expect(kindOf(ex('Extensión de Tríceps a una Mano en Polea', 'polea'), 10, 65)).toBe(
      'accesorio',
    );
  });
  it('compuestos, y pesados solo con buen peso para tu cuerpo', () => {
    expect(kindOf(ex('Jalón al pecho', 'maquina'), 55, 65)).toBe('compuesto');
    expect(kindOf(ex('Press de Banca', 'barra'), 40, 65)).toBe('compuesto');
    expect(kindOf(ex('Press de Banca', 'barra'), 50, 65)).toBe('pesado');
    expect(kindOf(ex('Sentadilla multipower', 'maquina'), 70, 65)).toBe('pesado');
    expect(kindOf(ex('Sentadilla multipower', 'maquina'), 70, null)).toBe('compuesto');
    // Con mancuernas el peso es por mano.
    expect(kindOf(ex('Press Militar mancuerna', 'mancuernas'), 40, 65)).toBe('compuesto');
  });
});

describe('cuánto subir', () => {
  it('según el equipo', () => {
    expect(stepFor(ex('Press de Banca', 'barra'), 'compuesto')).toBe(2.5);
    expect(stepFor(ex('Peso muerto', 'barra'), 'pesado')).toBe(5);
    expect(stepFor(ex('Prensa 45', 'maquina'), 'compuesto')).toBe(10);
    expect(stepFor(ex('Jalón al pecho', 'maquina'), 'compuesto')).toBe(5);
    expect(stepFor(ex('Bayesian Curl', 'polea'), 'accesorio')).toBe(2.5);
    expect(stepFor(ex('Curl Martillo', 'mancuernas'), 'accesorio')).toBe(2.5);
    expect(stepFor(ex('Plancha frontal', 'cuerpo'), 'accesorio')).toBeNull();
  });
});

describe('aviso para subir', () => {
  const curl = ex('Curl Martillo', 'mancuernas', 'curl');
  const jalon = ex('Jalón al pecho', 'maquina', 'jalon');

  it('sin historial no dice nada', () => {
    expect(progressionAdvice(curl, plan, [], 65, new Date('2026-12-14T12:00'))).toBeNull();
  });

  it('con poco tiempo espera, y dice desde cuándo', () => {
    const h = weekly('curl', '2026-12-14', 1, 15);
    expect(progressionAdvice(curl, plan, h, 65, new Date('2026-12-15T12:00'))).toEqual({
      status: 'esperar',
      from: 15,
      to: 17.5,
      due: '2027-01-11',
      kind: 'accesorio',
    });
  });

  it('accesorio: a las 4 semanas toca subir', () => {
    const h = weekly('curl', '2026-12-14', 4, 15);
    const a = progressionAdvice(curl, plan, h, 65, new Date('2027-01-11T12:00'));
    expect(a).toMatchObject({ status: 'subir', from: 15, to: 17.5, weeks: 4 });
  });

  it('compuesto: a las 4 semanas todavía no, a las 6 sí', () => {
    const h = weekly('jalon', '2026-12-14', 6, 55);
    expect(progressionAdvice(jalon, plan, h, 65, new Date('2027-01-11T12:00'))?.status).toBe(
      'esperar',
    );
    expect(progressionAdvice(jalon, plan, h, 65, new Date('2027-01-25T12:00'))).toMatchObject({
      status: 'subir',
      to: 60,
    });
  });

  it('si la última vez no completó las reps, todavía no', () => {
    const h = [...weekly('curl', '2026-12-14', 4, 15), session('2027-01-11', sets('curl', 15, [8, 7, 7]))];
    expect(progressionAdvice(curl, plan, h, 65, new Date('2027-01-12T12:00'))?.status).toBe('casi');
  });

  it('el reloj vuelve a cero cuando subís', () => {
    const h = [...weekly('curl', '2026-12-14', 4, 15), ...weekly('curl', '2027-01-11', 2, 17.5)];
    expect(progressionAdvice(curl, plan, h, 65, new Date('2027-01-19T12:00'))).toMatchObject({
      status: 'esperar',
      from: 17.5,
      to: 20,
      due: '2027-02-08',
    });
  });

  it('pocos entrenos con ese peso: no avisa aunque haya pasado el tiempo', () => {
    const h = [session('2026-12-14', sets('curl', 15, [8, 8, 8])), session('2027-01-11', sets('curl', 15, [8, 8, 8]))];
    expect(progressionAdvice(curl, plan, h, 65, new Date('2027-01-12T12:00'))?.status).toBe(
      'esperar',
    );
  });

  it('si hace mucho que no lo hacés, no avisa', () => {
    const h = weekly('curl', '2026-12-14', 4, 15);
    expect(progressionAdvice(curl, plan, h, 65, new Date('2027-02-20T12:00'))).toBeNull();
  });
});

describe('peso para arrancar', () => {
  it('repite el de la última vez salvo que toque subir', () => {
    expect(startingWeight(15, null)).toBe(15);
    expect(
      startingWeight(15, { status: 'esperar', from: 15, to: 17.5, due: '2027-01-11', kind: 'accesorio' }),
    ).toBe(15);
    expect(
      startingWeight(15, { status: 'subir', from: 15, to: 17.5, weeks: 4, kind: 'accesorio' }),
    ).toBe(17.5);
  });
});
