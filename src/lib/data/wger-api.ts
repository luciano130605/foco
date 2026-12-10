import { fromWger, type WgerPage } from '@/lib/domain/wger';
import type { Exercise } from '@/lib/domain/types';

export const WGER_URL = 'https://wger.de/api/v2/exerciseinfo/?limit=200';

/**
 * Baja todos los ejercicios de wger.de (API pública, sin clave), página por página.
 * `onProgress` recibe cuántos lleva y cuántos hay.
 */
export async function fetchWgerExercises(
  opts: {
    fetch?: typeof fetch;
    signal?: AbortSignal;
    onProgress?: (done: number, total: number) => void;
  } = {},
): Promise<Exercise[]> {
  const get = opts.fetch ?? fetch;
  const out: Exercise[] = [];
  let url: string | null = WGER_URL;
  let seen = 0;
  while (url) {
    const res: Response = await get(url, {
      headers: { Accept: 'application/json' },
      ...(opts.signal ? { signal: opts.signal } : {}),
    });
    if (!res.ok) throw new Error(`wger respondió ${res.status}`);
    const page = (await res.json()) as WgerPage;
    seen += page.results.length;
    for (const x of page.results) {
      const e = fromWger(x);
      if (e) out.push(e);
    }
    opts.onProgress?.(seen, page.count);
    url = page.next;
  }
  return out;
}
