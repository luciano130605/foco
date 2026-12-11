import { describe, expect, it } from 'vitest';
import { assistantStatuses, whenLabel, type Connection } from './connections';

const now = new Date(2026, 11, 11, 10, 0);
const at = (y: number, m: number, d: number, h = 9) => new Date(y, m, d, h).toISOString();

describe('whenLabel', () => {
  it('dice hoy, ayer, hace días o la fecha', () => {
    expect(whenLabel(at(2026, 11, 11, 1), now)).toBe('hoy');
    expect(whenLabel(at(2026, 11, 10, 23), now)).toBe('ayer');
    expect(whenLabel(at(2026, 11, 8), now)).toBe('hace 3 días');
    expect(whenLabel(at(2026, 10, 4), now)).toMatch(/^el 4 (de )?nov/);
  });
});

describe('assistantStatuses', () => {
  it('sin conexiones, los dos sin conectar', () => {
    expect(assistantStatuses([], now)).toEqual([
      { assistant: 'claude', connected: false, detail: 'Sin conectar' },
      { assistant: 'chatgpt', connected: false, detail: 'Sin conectar' },
    ]);
  });

  it('marca el conectado y el vencido', () => {
    const list: Connection[] = [
      { assistant: 'chatgpt', connectedAt: at(2026, 5, 1), lastUsedAt: at(2026, 6, 1), active: false },
      { assistant: 'claude', connectedAt: at(2026, 11, 10), lastUsedAt: at(2026, 11, 11), active: true },
      { assistant: 'otro', connectedAt: at(2026, 11, 10), lastUsedAt: at(2026, 11, 11), active: true },
    ];
    const [claude, gpt] = assistantStatuses(list, now);
    expect(claude).toEqual({ assistant: 'claude', connected: true, detail: 'Conectado · lo usó hoy' });
    expect(gpt?.connected).toBe(false);
    expect(gpt?.detail).toMatch(/^Desconectado · lo usó el 1 (de )?jul/);
  });
});
