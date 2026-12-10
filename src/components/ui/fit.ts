/**
 * Tamaño de letra para que la palabra más larga entre en el ancho sin cortarse.
 * Archivo Black mide ~0,68 em por letra en mayúsculas.
 */
export function fitSize(text: string, base: number, width = 346): number {
  const longest = Math.max(...text.split(/\s+/).map((w) => w.length), 1);
  return Math.min(base, Math.floor(width / (longest * 0.68)));
}
