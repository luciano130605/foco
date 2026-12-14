import { shortMonth } from '@/lib/domain/dates';
import { kg, repsLabel } from '@/lib/domain/format';
import type { Advice } from '@/lib/domain/progression';

const weeksLabel = (n: number) => (n === 1 ? '1 semana' : `${n} semanas`);

/**
 * Aviso de subir peso. "subir" y "casi" se ven como tarjeta; "esperar" es una línea chica,
 * para que no moleste mientras no toca.
 */
export function ProgressionNote({
  advice,
  planned,
  className = '',
  tone = 'tinta',
}: {
  advice: Advice | null;
  planned: { sets: number; reps: number | null };
  className?: string;
  /** Color de la tarjeta: oscura sobre fondos claros, clara sobre la tinta. */
  tone?: 'tinta' | 'tiza';
}) {
  if (!advice) return null;
  if (advice.status === 'esperar') {
    return (
      <p className={`text-sm opacity-75 ${className}`}>
        Próxima subida: {kg(advice.to)} kg desde el {shortMonth(advice.due)}.
      </p>
    );
  }
  const card = tone === 'tinta' ? 'bg-tinta text-senal' : 'bg-tiza text-tinta';
  if (advice.status === 'subir') {
    return (
      <div className={`${card} rounded-3xl px-5 py-4 ${className}`} role="status">
        <p className="eyebrow">Te toca subir</p>
        <p className="display mt-1.5 text-[34px] leading-none normal-case">
          {kg(advice.from)} → {kg(advice.to)} kg
        </p>
        <p className="mt-1.5 text-sm font-semibold opacity-85">
          Hace {weeksLabel(advice.weeks)} que hacés {kg(advice.from)} kg y completás las series.
        </p>
      </div>
    );
  }
  return (
    <div className={`rounded-3xl border-[3px] border-current px-5 py-4 ${className}`} role="status">
      <p className="eyebrow">Casi te toca subir</p>
      <p className="mt-1.5 text-[15px] font-semibold">
        Cuando completes {planned.sets} × {repsLabel(planned.reps)} con {kg(advice.from)} kg, subí a{' '}
        {kg(advice.to)} kg. Ya van {weeksLabel(advice.weeks)} con este peso.
      </p>
    </div>
  );
}
