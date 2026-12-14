import type { Equipment, Exercise, MuscleGroup } from './types';

/**
 * Los ejercicios de la rutina armada, ya convertidos desde wger.
 * Vienen con la app para que la rutina funcione aunque todavía no se haya
 * bajado la lista completa (o no haya internet). Imágenes y textos: wger.de, CC BY-SA 4.0.
 */
const IMG = 'https://wger.de/media/exercise-images/';
const e = (
  id: number,
  name: string,
  muscle: MuscleGroup,
  equipment: Equipment,
  image?: string,
): Exercise => ({
  id: `wger-${id}`,
  name,
  muscle,
  equipment,
  custom: false,
  imageUrl: image ? IMG + image : undefined,
});

export const FALLBACK_EXERCISES: readonly Exercise[] = [
  e(73, 'Press de banca', 'pecho', 'barra', '192/Bench-press-1.png.400x400_q85.png'),
  e(
    537,
    'Press inclinado con mancuernas',
    'pecho',
    'mancuernas',
    '16/Incline-press-1.png.400x400_q85.png',
  ),
  e(
    566,
    'Press de hombros con barra',
    'hombros',
    'barra',
    '119/seated-barbell-shoulder-press-large-1.png.400x400_q85.jpg',
  ),
  e(
    194,
    'Fondos en paralelas',
    'pecho',
    'cuerpo',
    '194/34600351-8b0b-4cb0-8daa-583537be15b0.png.400x400_q85.png',
  ),
  e(
    348,
    'Elevación lateral con mancuernas',
    'hombros',
    'mancuernas',
    '148/lateral-dumbbell-raises-large-2.png.400x400_q85.jpg',
  ),
  e(
    1185,
    'Extensión de tríceps en polea con cuerda',
    'brazos',
    'polea',
    '1185/c5ca283d-8958-4fd8-9d59-a3f52a3ac66b.jpg.400x400_q85.jpg',
  ),
  e(
    475,
    'Dominadas',
    'espalda',
    'cuerpo',
    '475/b0554016-16fd-4dbe-be47-a2a17d16ae0e.jpg.400x400_q85.jpg',
  ),
  e(
    83,
    'Remo inclinado con barra',
    'espalda',
    'barra',
    '109/Barbell-rear-delt-row-1.png.400x400_q85.jpg',
  ),
  e(355, 'Jalón al pecho', 'espalda', 'maquina'),
  e(
    1639,
    'Face pull inclinado con mancuernas',
    'espalda',
    'mancuernas',
    '1639/8927346e-f5ca-4795-bdf1-5ac9309401e7.webp.400x400_q85.jpg',
  ),
  e(
    92,
    'Curl de bíceps con mancuerna',
    'brazos',
    'mancuernas',
    '81/Biceps-curl-1.png.400x400_q85.png',
  ),
  e(272, 'Curl martillo', 'brazos', 'mancuernas', '86/Bicep-hammer-curl-1.png.400x400_q85.png'),
  e(615, 'Sentadillas', 'piernas', 'barra'),
  e(
    371,
    'Prensa de piernas',
    'piernas',
    'maquina',
    '371/d2136f96-3a43-4d4c-9944-1919c4ca1ce1.webp.400x400_q85.png',
  ),
  e(
    507,
    'Peso muerto rumano con barra',
    'piernas',
    'barra',
    '507/13d526ab-12fc-461e-828a-051dd7c13fb1.png.400x400_q85.png',
  ),
  e(
    366,
    'Curl femoral sentado',
    'piernas',
    'maquina',
    '366/f6f9b3c7-0039-4e59-b764-571d290e72ec.webp.400x400_q85.jpg',
  ),
  e(
    622,
    'Elevación de talón de pie',
    'gemelos',
    'maquina',
    '622/9a429bd0-afd3-4ad0-8043-e9beec901c81.jpeg.400x400_q85.jpg',
  ),
];

/**
 * Dibujos propios (public/dibujos/) para ejercicios que en wger no tienen foto.
 * Son de Foco, así que no dependen de wger ni de internet (se guardan con la app).
 * Para sumar otro: dibujo en public/dibujos/ y una línea acá.
 */
export const OWN_IMAGES: Readonly<Record<string, string>> = {
  'wger-355': '/dibujos/jalon-al-pecho.svg',
  'wger-1493': '/dibujos/bayesian-curl.svg',
  'wger-148': '/dibujos/pantorrillas-hack.svg',
  'wger-660': '/dibujos/triceps-polea-barra.svg',
  'wger-803': '/dibujos/triceps-polea-una-mano.svg',
  'wger-222': '/dibujos/face-pull.svg',
  'wger-173': '/dibujos/crunch-polea.svg',
};

/** El ejercicio con su dibujo propio, si no trae foto y tenemos uno. */
export function withOwnImage(e: Exercise): Exercise {
  const own = OWN_IMAGES[e.id];
  return own && !e.imageUrl ? { ...e, imageUrl: own } : e;
}

/** Ids de la primera versión (catálogo propio) → su equivalente en wger. */
export const LEGACY_IDS: Readonly<Record<string, string>> = {
  'press-banca': 'wger-73',
  'press-inclinado': 'wger-537',
  'press-declinado': 'wger-185',
  'aperturas-polea': 'wger-237',
  fondos: 'wger-194',
  'press-militar': 'wger-566',
  'elevaciones-laterales': 'wger-348',
  'face-pull': 'wger-1639',
  dominadas: 'wger-475',
  'remo-barra': 'wger-83',
  'jalon-pecho': 'wger-355',
  'remo-mancuerna': 'wger-81',
  'peso-muerto': 'wger-184',
  sentadilla: 'wger-615',
  prensa: 'wger-371',
  'peso-muerto-rumano': 'wger-507',
  estocadas: 'wger-205',
  'camilla-femoral': 'wger-366',
  gemelos: 'wger-622',
  'curl-mancuernas': 'wger-92',
  'curl-martillo': 'wger-272',
  'triceps-polea': 'wger-1185',
  'press-frances': 'wger-246',
  plancha: 'wger-458',
};
