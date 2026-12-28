/**
 * Limpieza compartida entre frontend y backend para textos libres.
 * Colapsa saltos de línea, tabuladores y espacios repetidos en un solo espacio.
 */
export function normalizeFreeText(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Cuenta caracteres reales (puntos de código), no unidades UTF-16. */
export function countCharacters(text: string): number {
  return Array.from(text).length;
}

export function truncateCharacters(text: string, max: number): string {
  const characters = Array.from(text);
  if (characters.length <= max) return text;
  return characters.slice(0, max).join('');
}
