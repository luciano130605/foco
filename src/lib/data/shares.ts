import { api, repo } from './index';
import type { ShareDraft, SharedRoutine, ShareSummary } from '@/lib/domain/share';
import type { Exercise, Routine } from '@/lib/domain/types';

/*
 * Rutinas compartidas. A diferencia del resto, esto va directo al servidor
 * (crear o abrir un link necesita internet).
 */

/** Crea un link con una copia de los días elegidos. */
export const createShare = (draft: ShareDraft) =>
  api.request<SharedRoutine>('POST', '/me/shares', draft);

export const listShares = () => api.request<ShareSummary[]>('GET', '/me/shares');

export const deleteShare = (id: string) =>
  api.request<{ ok: true }>('DELETE', `/me/shares/${encodeURIComponent(id)}`);

/** Abre un link (no hace falta cuenta). */
export const getShare = (id: string) =>
  api.request<SharedRoutine>('GET', `/shares/${encodeURIComponent(id)}`);

/**
 * Guarda la rutina importada. Antes guarda los ejercicios propios de quien la compartió
 * (si no, la rutina tendría ejercicios que esta cuenta no conoce).
 */
export async function saveImported(share: SharedRoutine, routine: Routine) {
  const known = new Set((await repo.listExercises()).map((e) => e.id));
  for (const e of share.exercises) {
    if (known.has(e.id)) continue;
    const exercise: Exercise = {
      id: e.id,
      name: e.name,
      muscle: e.muscle,
      equipment: e.equipment,
      custom: e.custom,
      ...(e.imageUrl ? { imageUrl: e.imageUrl } : {}),
    };
    await repo.saveExercise(exercise);
  }
  await repo.saveRoutine(routine);
}

const PENDING_KEY = 'foco:importar';

/** Alguien abrió un link sin sesión: se guarda para volver a él después de entrar. */
export function rememberPendingImport(id: string) {
  localStorage.setItem(PENDING_KEY, id);
}

/** Después de entrar: el link que estaba mirando (una sola vez) o `fallback`. */
export function afterLoginPath(fallback: string): string {
  if (typeof localStorage === 'undefined') return fallback;
  const id = localStorage.getItem(PENDING_KEY);
  if (!id) return fallback;
  localStorage.removeItem(PENDING_KEY);
  return `/r?c=${encodeURIComponent(id)}`;
}
