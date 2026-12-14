/** Tipos del dominio de Foco. No dependen de cómo se guardan los datos. */

export type MuscleGroup =
  'pecho' | 'espalda' | 'piernas' | 'gemelos' | 'hombros' | 'brazos' | 'core' | 'cardio';
export type Equipment =
  'barra' | 'mancuernas' | 'maquina' | 'polea' | 'cuerpo' | 'kettlebell' | 'banda' | 'pelota';

export interface Exercise {
  id: string;
  name: string;
  muscle: MuscleGroup;
  equipment: Equipment;
  /** true si lo creó el usuario (no viene de la API). */
  custom: boolean;
  /** Foto o dibujo del ejercicio (de wger). */
  imageUrl?: string | undefined;
  /** Cómo se hace, en texto plano. */
  description?: string | undefined;
}

/** Lunes = 0 … Domingo = 6. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface PlannedExercise {
  exerciseId: string;
  sets: number;
  /** Repeticiones objetivo; null = al fallo. */
  reps: number | null;
}

export interface RoutineDay {
  weekday: Weekday;
  /** Nombre corto: "Empuje", "Tirón", "Piernas"… */
  name: string;
  /** Músculos que trabaja, para mostrar. */
  focus: string;
  exercises: PlannedExercise[];
}

export interface Routine {
  /** Solo los días de entreno; los que faltan son descanso. */
  days: RoutineDay[];
}

export interface SetLog {
  exerciseId: string;
  weightKg: number;
  reps: number;
  doneAt: string;
}

export interface WorkoutSession {
  id: string;
  /** Fecha local YYYY-MM-DD. */
  date: string;
  dayName: string;
  focus: string;
  plan: PlannedExercise[];
  sets: SetLog[];
  startedAt: string;
  finishedAt: string | null;
  /** Si es un entreno rehecho: id del que reemplaza (se borra al terminar este). */
  replaces?: string;
}

export interface BodyWeightEntry {
  /** Fecha local YYYY-MM-DD (una medición por día). */
  date: string;
  kg: number;
}

export interface Profile {
  id: string;
  name: string;
  email: string;
  heightCm: number;
  age: number;
  createdAt: string;
}

export interface ReminderSettings {
  train: boolean;
  /** Hora local HH:MM. */
  time: string;
  restEnd: boolean;
  weeklySummary: boolean;
  records: boolean;
}

export interface Settings {
  defaultRestSec: number;
  reminders: ReminderSettings;
}

export const DEFAULT_SETTINGS: Settings = {
  defaultRestSec: 120,
  reminders: { train: true, time: '17:30', restEnd: true, weeklySummary: true, records: false },
};

export const MUSCLE_LABEL: Record<MuscleGroup, string> = {
  pecho: 'Pecho',
  espalda: 'Espalda',
  piernas: 'Piernas',
  gemelos: 'Gemelos',
  hombros: 'Hombros',
  brazos: 'Brazos',
  core: 'Abdomen',
  cardio: 'Cardio',
};

export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  barra: 'Barra',
  mancuernas: 'Mancuernas',
  maquina: 'Máquina',
  polea: 'Polea',
  cuerpo: 'Peso corporal',
  kettlebell: 'Kettlebell',
  banda: 'Banda elástica',
  pelota: 'Pelota suiza',
};

export const WEEKDAY_SHORT = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'] as const;
export const WEEKDAY_LONG = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
] as const;
