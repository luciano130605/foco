import { describe, expect, it } from 'vitest';
import { fromWger, stripHtml, type WgerExerciseInfo } from './wger';

const base: WgerExerciseInfo = {
  id: 73,
  category: { id: 11 },
  equipment: [{ id: 8 }, { id: 1 }],
  images: [
    { is_main: false, thumbnails: { medium: 'b.png' } },
    { is_main: true, thumbnails: { small: 's.png', medium: 'm.png' } },
  ],
  translations: [
    { language: 2, name: 'Bench Press', description: '<p>Lie down</p>' },
    {
      language: 4,
      name: 'press de  Banca',
      description: '<p>Acostate&nbsp;en el banco.</p><ul><li>Bajá</li><li>Subí</li></ul>',
    },
  ],
};

describe('fromWger', () => {
  it('prefiere español, limpia el nombre y elige el equipo principal', () => {
    expect(fromWger(base)).toEqual({
      id: 'wger-73',
      name: 'Press de Banca',
      muscle: 'pecho',
      equipment: 'barra',
      custom: false,
      imageUrl: 'm.png',
      description: 'Acostate en el banco.\nBajá\nSubí',
    });
  });
  it('usa inglés si no hay español', () => {
    const x = { ...base, translations: [base.translations[0]!] };
    expect(fromWger(x)?.name).toBe('Bench Press');
  });
  it('sin equipo es máquina; sin categoría conocida se descarta', () => {
    expect(fromWger({ ...base, equipment: [] })?.equipment).toBe('maquina');
    expect(fromWger({ ...base, equipment: [{ id: 7 }] })?.equipment).toBe('cuerpo');
    expect(fromWger({ ...base, category: { id: 999 } })).toBeNull();
    expect(fromWger({ ...base, translations: [] })).toBeNull();
  });
});

describe('stripHtml', () => {
  it('saca etiquetas y decodifica entidades', () => {
    expect(stripHtml('<p>A&amp;B &#233; &#xe9;</p><p>  C </p>')).toBe('A&B é é\nC');
    expect(stripHtml('')).toBe('');
  });
});
