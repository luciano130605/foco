import type {
  BodyWeightEntry,
  Exercise,
  Profile,
  Routine,
  Settings,
  WorkoutSession,
} from '@/lib/domain/types';

/**
 * Todo lo que la app lee y guarda pasa por acá.
 * - IndexedDBRepository: guarda en el celu (funciona sin internet).
 * - SyncedRepository: lo mismo + sube cada cambio al servidor cuando hay conexión.
 */
export interface FocoRepository {
  getProfile(): Promise<Profile | null>;
  saveProfile(profile: Profile): Promise<void>;

  getRoutine(): Promise<Routine | null>;
  saveRoutine(routine: Routine): Promise<void>;

  /** Ejercicios de la API + propios, ordenados por nombre. */
  listExercises(): Promise<Exercise[]>;
  /** Guarda un ejercicio creado por el usuario. */
  saveExercise(exercise: Exercise): Promise<void>;
  /** Reemplaza la lista de ejercicios bajada de la API. */
  replaceCatalog(exercises: Exercise[], syncedAt: string): Promise<void>;
  /** Cuándo se bajó la lista por última vez (ISO) o null si nunca. */
  getCatalogSyncedAt(): Promise<string | null>;

  listSessions(): Promise<WorkoutSession[]>;
  getSession(id: string): Promise<WorkoutSession | null>;
  saveSession(session: WorkoutSession): Promise<void>;
  deleteSession(id: string): Promise<void>;
  /** Entreno empezado y no terminado (para retomarlo si se cierra la app). */
  getActiveSession(): Promise<WorkoutSession | null>;

  listBodyWeight(): Promise<BodyWeightEntry[]>;
  saveBodyWeight(entry: BodyWeightEntry): Promise<void>;

  getSettings(): Promise<Settings>;
  saveSettings(settings: Settings): Promise<void>;

  /** Borra la cuenta y todos sus datos. */
  clearAll(): Promise<void>;
}

/** Todo lo de un usuario, como lo devuelve el servidor. */
export interface Snapshot {
  profile: Profile;
  routine: Routine | null;
  settings: Settings | null;
  exercises: Exercise[];
  sessions: WorkoutSession[];
  bodyweight: BodyWeightEntry[];
}

export interface AuthUser {
  id: string;
  email: string;
}

export interface AuthService {
  register(name: string, email: string, password: string): Promise<AuthUser>;
  login(email: string, password: string): Promise<AuthUser>;
  logout(): Promise<void>;
  currentUser(): Promise<AuthUser | null>;
}

export class AuthError extends Error {
  constructor(
    message: string,
    readonly code: 'email-en-uso' | 'credenciales' | 'datos-invalidos' | 'sin-conexion',
  ) {
    super(message);
    this.name = 'AuthError';
  }
}
