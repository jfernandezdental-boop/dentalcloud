import type { ToothStatus } from '@/lib/odontogram3d';

// ───────────── Aspecto según estado clínico ─────────────
export type Look = {
  enamel: string;
  metal: number;
  rough: number;
  root: string;
  rootEmissive: string;
  rootEmissiveI: number;
  emissive: string;
  emissiveI: number;
  ghost: boolean;
};

export function lookOf(status: ToothStatus, selected: boolean, hovered: boolean): Look {
  const l: Look = {
    enamel: '#f1e8d4',
    metal: 0,
    rough: 0.42,
    root: '#d9c6a0',
    rootEmissive: '#000000',
    rootEmissiveI: 0,
    emissive: '#000000',
    emissiveI: 0,
    ghost: false,
  };
  switch (status) {
    case 'crown':
      l.enamel = '#e3b53f';
      l.metal = 0.85;
      l.rough = 0.25;
      break;
    case 'root_canal':
      l.root = '#9333ea';
      l.rootEmissive = '#7e22ce';
      l.rootEmissiveI = 0.75;
      break;
    case 'bridge':
      l.enamel = '#f59a4d';
      l.rough = 0.5;
      break;
    case 'extraction_planned':
      l.enamel = '#fda4af';
      l.emissive = '#f43f5e';
      l.emissiveI = 0.28;
      break;
    case 'missing':
      l.enamel = '#94a3b8';
      l.root = '#94a3b8';
      l.ghost = true;
      break;
    default:
      break;
  }
  if (selected) {
    l.emissive = '#1d4ed8';
    l.emissiveI = 0.38;
  } else if (hovered) {
    l.emissive = '#334155';
    l.emissiveI = 0.28;
  }
  return l;
}
