import { ApiAuthService, ApiClient } from './api';
import { IndexedDBRepository } from './indexeddb';
import type { AuthService } from './repository';
import { SyncedRepository } from './synced';

/*
 * Punto único donde se elige de dónde salen los datos:
 * todo se guarda en el celu (IndexedDB) y se sincroniza con foco-back.
 */
const local = new IndexedDBRepository();
export const api = new ApiClient();
export const repo = new SyncedRepository(local, api);
export const auth: AuthService = new ApiAuthService(
  api,
  (user, profile, isNew) => repo.adopt(user, profile, isNew),
  () => repo.forget(),
);

export type { AuthService, FocoRepository } from './repository';
export { AuthError } from './repository';
