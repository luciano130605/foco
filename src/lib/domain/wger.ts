import type { Equipment, Exercise, MuscleGroup } from './types';

/** Lo que usamos de /api/v2/exerciseinfo/ de wger.de (el resto se ignora). */
export interface WgerExerciseInfo {
  id: number;
  category: { id: number };
  equipment: { id: number }[];
  images: { is_main: boolean; thumbnails?: { small?: string; medium?: string } }[];
  translations: { language: number; name: string; description: string }[];
}

export interface WgerPage {
  count: number;
  next: string | null;
  results: WgerExerciseInfo[];
}

export const WGER_LANG = { es: 4, en: 2 } as const;

const CATEGORY: Record<number, MuscleGroup> = {
  10: 'core',
  8: 'brazos',
  12: 'espalda',
  14: 'gemelos',
  15: 'cardio',
  11: 'pecho',
  9: 'piernas',
  13: 'hombros',
};

// Si trae varios equipos, gana el primero de esta lista (el que "define" el ejercicio).
const EQUIPMENT_PRIORITY: [number, Equipment][] = [
  [1, 'barra'],
  [2, 'barra'],
  [3, 'mancuernas'],
  [12, 'polea'],
  [10, 'kettlebell'],
  [11, 'banda'],
  [5, 'pelota'],
  [6, 'cuerpo'],
  [7, 'cuerpo'],
  [4, 'cuerpo'],
  [8, 'cuerpo'],
  [9, 'cuerpo'],
];

const ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
};

/** HTML de wger → texto plano legible. */
export function stripHtml(html: string): string {
  return html
    .replace(/<\/(p|li|h\d)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, code: string) => {
      if (code[0] === '#') {
        const n =
          code[1]?.toLowerCase() === 'x'
            ? parseInt(code.slice(2), 16)
            : parseInt(code.slice(1), 10);
        return Number.isFinite(n) ? String.fromCodePoint(n) : m;
      }
      return ENTITIES[code.toLowerCase()] ?? m;
    })
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Convierte un ejercicio de wger al formato de Foco. Prefiere el nombre en español. */
export function fromWger(x: WgerExerciseInfo): Exercise | null {
  const t =
    x.translations.find((t) => t.language === WGER_LANG.es && t.name.trim()) ??
    x.translations.find((t) => t.language === WGER_LANG.en && t.name.trim());
  const muscle = CATEGORY[x.category.id];
  if (!t || !muscle) return null;

  const ids = new Set(x.equipment.map((e) => e.id));
  // Sin equipo cargado, en wger casi siempre es una máquina (prensa, camilla…).
  const equipment = EQUIPMENT_PRIORITY.find(([id]) => ids.has(id))?.[1] ?? 'maquina';
  const image = x.images.find((i) => i.is_main) ?? x.images[0];
  const description = stripHtml(t.description);

  return {
    id: `wger-${x.id}`,
    name: capitalize(t.name.trim().replace(/\s+/g, ' ')),
    muscle,
    equipment,
    custom: false,
    imageUrl: image?.thumbnails?.medium ?? image?.thumbnails?.small,
    description: description || undefined,
  };
}
