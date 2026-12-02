/** Texto sin mayúsculas ni tildes, para comparar búsquedas ("Gómez" encuentra "gomez"). */
export const normText = (s: unknown): string =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

/** Documento sin puntos, espacios ni guion: "12.345.678-K" y "12345678k" son lo mismo. */
export const normDoc = (s: unknown): string => normText(s).replace(/[\s.\-]/g, '');

/**
 * Búsqueda de pacientes: todas las palabras escritas deben aparecer (en cualquier orden) en el texto
 * (nombre, teléfono, correo, HC…) o ser parte del documento.
 */
export function matchesQuery(query: string, text: string, doc?: string | null): boolean {
  const tokens = query.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const hay = normText(text);
  const d = normDoc(doc);
  return tokens.every((t) => hay.includes(normText(t)) || (d !== '' && normDoc(t) !== '' && d.includes(normDoc(t))));
}
