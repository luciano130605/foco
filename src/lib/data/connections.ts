import { api } from './index';
import type { Connection } from '@/lib/domain/connections';

/** Asistentes conectados a la cuenta (va directo al servidor: necesita internet). */
export const listConnections = () => api.request<Connection[]>('GET', '/me/connections');
