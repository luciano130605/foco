const kgFormat = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 });
const intFormat = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });

/** 52.5 → "52,5"; 60 → "60" */
export const kg = (n: number): string => kgFormat.format(n);

/** 9840 → "9.840" */
export const int = (n: number): string => intFormat.format(n);

/** Peso de una serie: en ejercicios con el cuerpo, 0 = "cuerpo" y >0 = "+5". */
export function weightLabel(weightKg: number, bodyweight: boolean): string {
  if (!bodyweight) return kg(weightKg);
  return weightKg === 0 ? 'cuerpo' : `+${kg(weightKg)}`;
}

export const repsLabel = (reps: number | null): string => (reps === null ? 'fallo' : String(reps));

/** 84 → "1:24" */
export function clock(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** 62 → "1 h 02 min"; 48 → "48 min" */
export function minutesLabel(min: number): string {
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;
}

/** Toneladas con una decimal a partir de 10 t, si no kilos. */
export function volumeLabel(totalKg: number): string {
  return totalKg >= 10_000 ? `${kg(Math.round(totalKg / 100) / 10)} t` : `${int(totalKg)} kg`;
}
