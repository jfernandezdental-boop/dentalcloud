'use client';
import React, { useMemo, useState } from 'react';
import { ThreeEvent } from '@react-three/fiber';
import { Html, useCursor } from '@react-three/drei';
import * as THREE from 'three';
import {
  LOWER_FDI,
  UPPER_FDI,
  toothKindOf,
  type TeethState,
  type ToothKind,
  type ToothStatus,
} from '@/lib/odontogram3d';

/**
 * Arcada anatómica generada por código (no necesita ningún archivo .glb): 32 piezas FDI individuales con
 * forma según su tipo (incisivo, canino, premolar, molar), raíces, encía y aspecto propio por estado clínico.
 * Si existe public/models/odontograma.glb, el visor usa ese modelo en su lugar.
 */

export type ArchProps = {
  teeth: TeethState;
  selected: string | null;
  onSelect: (fdi: string | null) => void;
  showUpper: boolean;
  showLower: boolean;
  /** Atenúa las piezas sanas para destacar los hallazgos */
  onlyFindings: boolean;
};

// ───────────── Dimensiones (mesiodistal, vestíbulo-lingual, altura de corona, largo de raíz) ─────────────
type Dim = { w: number; t: number; h: number; root: number };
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

function dimOf(fdi: string): Dim {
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
function crownGeom(kind: ToothKind): THREE.LatheGeometry {
  return (crownGeoms[kind] ??= new THREE.LatheGeometry(
    PROFILES[kind].map(([r, y]) => new THREE.Vector2(r, y)),
    28,
  ));
}

let sphereGeo: THREE.SphereGeometry | null = null;
const unitSphere = () => (sphereGeo ??= new THREE.SphereGeometry(1, 16, 12));
let torusGeo: THREE.TorusGeometry | null = null;
const thread = () => (torusGeo ??= new THREE.TorusGeometry(1, 0.3, 8, 24));
let cylGeo: THREE.CylinderGeometry | null = null;
const unitCyl = () => (cylGeo ??= new THREE.CylinderGeometry(1, 1, 1, 20));
let rootGeo: THREE.CylinderGeometry | null = null;
// Raíz unitaria: base (cuello) de radio 1 hacia abajo, ápice fino hacia arriba, largo 1
const unitRoot = () => (rootGeo ??= new THREE.CylinderGeometry(0.12, 1, 1, 12, 1));

const noRaycast = () => null;

// ───────────── Raíces por tipo de pieza ─────────────
type Root = { x: number; z: number; rx: number; rz: number; r: number };
function rootsOf(fdi: string, upper: boolean, d: Dim): Root[] {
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

// ───────────── Aspecto según estado clínico ─────────────
type Look = {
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

function lookOf(status: ToothStatus, selected: boolean, hovered: boolean): Look {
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

// PLACEHOLDER_REST - file continues in next push if truncated
export default function AnatomicalArch({ teeth, selected, onSelect, showUpper, showLower, onlyFindings }: ArchProps) {
  return null;
}
