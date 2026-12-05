import * as THREE from 'three';
import type { ToothKind } from '@/lib/odontogram3d';

/** Geometría y disposición de la arcada anatómica (sin React). */

// ───────────── Dimensiones (mesiodistal, vestíbulo-lingual, altura de corona, largo de raíz) ─────────────
export type Dim = { w: number; t: number; h: number; root: number };
const DIM: Record<string, Dim> = {
  '1': { w: 0.36, t: 0.26, h: 0.72, root: 0.95 },
  '2': { w: 0.3, t: 0.24, h: 0.66, root: 0.9 },
  '3': { w: 0.34, t: 0.32, h: 0.8, root: 1.15 },
  '4': { w: 0.32, t: 0.4, h: 0.62, root: 0.9 },
  '5': { w: 0.31, t: 0.4, h: 0.6, root: 0.9 },
  '6': { w: 0.46, t: 0.5, h: 0.56, root: 0.85 },
  '7': { w: 0.44, t: 0.48, h: 0.54, root: 0.82 },
  '8': { w: 0.4, t: 0.44, h: 0.5, root: 0.7 },
};

export function dimOf(fdi: string): Dim {
  const base = DIM[fdi[1]];
  const lower = fdi[0] === '3' || fdi[0] === '4';
  // Los incisivos inferiores son más estrechos
  return lower && Number(fdi[1]) <= 2 ? { ...base, w: base.w * 0.76 } : base;
}

// ───────────── Geometrías compartidas ─────────────
const PROFILES: Record<ToothKind, [number, number][]> = {
  incisor: [[0.001, 0], [0.44, 0], [0.5, 0.06], [0.5, 0.45], [0.42, 0.8], [0.34, 1], [0.001, 1]],
  canine: [[0.001, 0], [0.14, 0.05], [0.34, 0.2], [0.5, 0.5], [0.44, 0.8], [0.34, 1], [0.001, 1]],
  premolar: [[0.001, 0], [0.4, 0], [0.5, 0.12], [0.5, 0.5], [0.4, 0.85], [0.32, 1], [0.001, 1]],
  molar: [[0.001, 0.02], [0.45, 0.02], [0.5, 0.12], [0.5, 0.6], [0.42, 0.9], [0.36, 1], [0.001, 1]],
};

const crownGeoms: Partial<Record<ToothKind, THREE.LatheGeometry>> = {};
export function crownGeom(kind: ToothKind): THREE.LatheGeometry {
  return (crownGeoms[kind] ??= new THREE.LatheGeometry(
    PROFILES[kind].map(([r, y]) => new THREE.Vector2(r, y)),
    28,
  ));
}

let sphereGeo: THREE.SphereGeometry | null = null;
export const unitSphere = () => (sphereGeo ??= new THREE.SphereGeometry(1, 16, 12));
let torusGeo: THREE.TorusGeometry | null = null;
export const thread = () => (torusGeo ??= new THREE.TorusGeometry(1, 0.3, 8, 24));
let cylGeo: THREE.CylinderGeometry | null = null;
export const unitCyl = () => (cylGeo ??= new THREE.CylinderGeometry(1, 1, 1, 20));
let rootGeo: THREE.CylinderGeometry | null = null;
// Raíz unitaria: base (cuello) de radio 1 hacia abajo, ápice fino hacia arriba, largo 1
export const unitRoot = () => (rootGeo ??= new THREE.CylinderGeometry(0.12, 1, 1, 12, 1));

export const noRaycast = () => null;

// ───────────── Raíces por tipo de pieza ─────────────
export type Root = { x: number; z: number; rx: number; rz: number; r: number };
export function rootsOf(fdi: string, upper: boolean, d: Dim): Root[] {
  const digit = Number(fdi[1]);
  if (digit <= 3) return [{ x: 0, z: 0, rx: 0, rz: 0, r: d.w * 0.32 }];
  if (digit <= 5) {
    return digit === 4 && upper
      ? [
          { x: 0, z: d.t * 0.2, rx: 0.16, rz: 0, r: d.w * 0.2 },
          { x: 0, z: -d.t * 0.2, rx: -0.16, rz: 0, r: d.w * 0.2 },
        ]
      : [{ x: 0, z: 0, rx: 0, rz: 0, r: d.w * 0.34 }];
  }
  if (digit === 8) return [{ x: 0, z: 0, rx: 0, rz: 0, r: d.w * 0.4 }];
  return upper
    ? [
        { x: -d.w * 0.22, z: d.t * 0.16, rx: 0.1, rz: 0.14, r: d.w * 0.19 },
        { x: d.w * 0.22, z: d.t * 0.16, rx: 0.1, rz: -0.14, r: d.w * 0.19 },
        { x: 0, z: -d.t * 0.22, rx: -0.2, rz: 0, r: d.w * 0.22 },
      ]
    : [
        { x: -d.w * 0.22, z: 0, rx: 0, rz: 0.12, r: d.w * 0.24 },
        { x: d.w * 0.22, z: 0, rx: 0, rz: -0.12, r: d.w * 0.24 },
      ];
}

// ───────────── Disposición en arcada ─────────────
export type Slot = { x: number; z: number; yaw: number };

/** Coloca cada pieza sobre una elipse según su ancho real, de la línea media hacia el fondo. */
export function layoutArch(upper: boolean): Record<string, Slot> {
  const scale = upper ? 1 : 0.93;
  const A = 1.95 * scale;
  const B = 3.0 * scale;
  const zShift = upper ? 0 : -0.14; // resalte: los incisivos superiores cubren a los inferiores

  // Tabla de longitud de arco acumulada (φ → longitud)
  const step = 0.002;
  const phis: number[] = [];
  const lens: number[] = [];
  let acc = 0;
  for (let phi = 0; phi <= 2.0; phi += step) {
    if (phi > 0) acc += Math.hypot(A * Math.cos(phi), B * Math.sin(phi)) * step;
    phis.push(phi);
    lens.push(acc);
  }
  const phiAt = (len: number) => {
    let i = 0;
    while (i < lens.length - 1 && lens[i] < len) i++;
    return phis[i];
  };

  const quadrants = upper ? [1, 2] : [4, 3];
  const out: Record<string, Slot> = {};
  quadrants.forEach((q, qi) => {
    const sign = qi === 0 ? -1 : 1; // cuadrante derecho del paciente = izquierda de la pantalla
    let travelled = 0.004;
    for (let n = 1; n <= 8; n++) {
      const fdi = `${q}${n}`;
      const w = dimOf(fdi).w * scale;
      const phi = phiAt(travelled + w / 2) * sign;
      out[fdi] = {
        x: A * Math.sin(phi),
        z: B * Math.cos(phi) - B + zShift,
        yaw: Math.atan2(B * Math.sin(phi), A * Math.cos(phi)),
      };
      travelled += w + 0.008;
    }
  });
  return out;
}
