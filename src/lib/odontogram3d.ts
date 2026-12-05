// Lógica del odontograma 3D (sin dependencias de three.js: se puede usar en cualquier parte).

export type ToothStatus =
  | 'healthy'
  | 'caries'
  | 'crown'
  | 'filling'
  | 'root_canal'
  | 'implant'
  | 'missing'
  | 'bridge'
  | 'extraction_planned';

export const STATUS_ORDER: ToothStatus[] = [
  'healthy', 'caries', 'filling', 'crown', 'root_canal', 'implant', 'bridge', 'missing', 'extraction_planned',
];

export const STATUS_COLORS: Record<ToothStatus, string> = {
  healthy: '#f8fafc',
  caries: '#ef4444',
  crown: '#eab308',
  filling: '#22c55e',
  root_canal: '#a855f7',
  implant: '#3b82f6',
  missing: '#94a3b8',
  bridge: '#f97316',
  extraction_planned: '#f43f5e',
};

export const STATUS_LABELS: Record<ToothStatus, string> = {
  healthy: 'Sano',
  caries: 'Caries',
  crown: 'Corona',
  filling: 'Obturación',
  root_canal: 'Endodoncia',
  implant: 'Implante',
  missing: 'Ausente',
  bridge: 'Puente',
  extraction_planned: 'Extracción planificada',
};

/** Solo piezas con estado distinto de "sano": { "16": "caries", "11": "crown" } */
export type TeethState = Record<string, ToothStatus>;

/** Numeración FDI de la dentición permanente, en el orden en que se dibuja la arcada. */
export const UPPER_FDI = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
export const LOWER_FDI = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];
export const ALL_FDI = [...UPPER_FDI, ...LOWER_FDI].map(String);
const FDI_SET = new Set(ALL_FDI);

export const isFdi = (v: string): boolean => FDI_SET.has(v);

export function isToothStatus(v: unknown): v is ToothStatus {
  return typeof v === 'string' && (STATUS_ORDER as string[]).includes(v);
}

/** Limpia lo que llega de la base de datos: solo piezas FDI válidas con un estado válido y distinto de "sano". */
export function sanitizeTeeth(raw: unknown): TeethState {
  const out: TeethState = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [fdi, status] of Object.entries(raw as Record<string, unknown>)) {
    if (isFdi(fdi) && isToothStatus(status) && status !== 'healthy') out[fdi] = status;
  }
  return out;
}

export function teethEqual(a: TeethState, b: TeethState): boolean {
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => a[k] === b[k]);
}

/** Resumen por estado (sin contar piezas sanas), para mostrar conteos y listas. */
export function summarizeTeeth(teeth: TeethState): { status: ToothStatus; teeth: string[] }[] {
  return STATUS_ORDER.filter((s) => s !== 'healthy')
    .map((status) => ({
      status,
      teeth: Object.keys(teeth)
        .filter((k) => teeth[k] === status)
        .sort((x, y) => ALL_FDI.indexOf(x) - ALL_FDI.indexOf(y)),
    }))
    .filter((g) => g.teeth.length > 0);
}

/**
 * Pieza FDI a partir del nombre de una malla del modelo 3D. Acepta "16", "Tooth_16", "diente-16", "16_crown"…
 * Devuelve null si el nombre no contiene una pieza FDI permanente válida.
 */
export function fdiFromName(name: string): string | null {
  const m = name.match(/(?:^|\D)([1-4][1-8])(?:\D|$)/);
  return m && isFdi(m[1]) ? m[1] : null;
}

/** Tipo anatómico según el segundo dígito FDI: 1-2 incisivos, 3 canino, 4-5 premolares, 6-8 molares. */
export type ToothKind = 'incisor' | 'canine' | 'premolar' | 'molar';

export function toothKindOf(fdi: string): ToothKind {
  const n = Number(fdi[1]);
  if (n <= 2) return 'incisor';
  if (n === 3) return 'canine';
  if (n <= 5) return 'premolar';
  return 'molar';
}

const TOOTH_NAMES: Record<string, string> = {
  '1': 'Incisivo central',
  '2': 'Incisivo lateral',
  '3': 'Canino',
  '4': 'Primer premolar',
  '5': 'Segundo premolar',
  '6': 'Primer molar',
  '7': 'Segundo molar',
  '8': 'Tercer molar',
};

/** Nombre clínico de la pieza a partir del FDI: "16" → "Primer molar superior derecho". */
export function toothDescription(fdi: string): string {
  if (!isFdi(fdi)) return '';
  const arch = fdi[0] === '1' || fdi[0] === '2' ? 'superior' : 'inferior';
  const side = fdi[0] === '1' || fdi[0] === '4' ? 'derecho' : 'izquierdo';
  return `${TOOTH_NAMES[fdi[1]]} ${arch} ${side}`;
}

/** Ejemplo para la clínica de demostración (nunca se usa en clínicas reales). */
export const DEMO_TEETH: TeethState = {
  '16': 'caries',
  '11': 'crown',
  '26': 'filling',
  '36': 'root_canal',
  '46': 'implant',
  '48': 'missing',
};
