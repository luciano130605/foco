/*
 * Asistentes (Claude, ChatGPT) conectados a la cuenta por el conector de Foco.
 * El servidor anota cuándo se conectó cada uno y cuándo usó la cuenta por última vez.
 */

export type Assistant = 'claude' | 'chatgpt';

export interface Connection {
  assistant: Assistant | 'otro';
  connectedAt: string;
  lastUsedAt: string;
  /** Usó la cuenta en los últimos 90 días (si no, su acceso ya venció). */
  active: boolean;
}

export const ASSISTANT_LABEL: Record<Assistant, string> = { claude: 'Claude', chatgpt: 'ChatGPT' };

export interface AssistantStatus {
  assistant: Assistant;
  connected: boolean;
  /** "Conectado · lo usó hoy", "Sin conectar"… */
  detail: string;
}

const DAY = 86_400_000;

/** Cuándo, en palabras: "hoy", "ayer", "hace 3 días", "el 4 de nov". */
export function whenLabel(iso: string, now: Date): string {
  const at = new Date(iso);
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(at)) / DAY);
  if (days <= 0) return 'hoy';
  if (days === 1) return 'ayer';
  if (days < 7) return `hace ${days} días`;
  return `el ${at.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }).replace('.', '')}`;
}

/** Claude y ChatGPT, siempre en ese orden, con si están conectados. */
export function assistantStatuses(list: Connection[], now: Date): AssistantStatus[] {
  return (['claude', 'chatgpt'] as const).map((assistant) => {
    const c = list.find((x) => x.assistant === assistant);
    if (!c) return { assistant, connected: false, detail: 'Sin conectar' };
    if (!c.active) return { assistant, connected: false, detail: `Desconectado · lo usó ${whenLabel(c.lastUsedAt, now)}` };
    return { assistant, connected: true, detail: `Conectado · lo usó ${whenLabel(c.lastUsedAt, now)}` };
  });
}
