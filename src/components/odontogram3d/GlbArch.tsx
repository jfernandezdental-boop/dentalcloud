'use client';
import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { ThreeEvent } from '@react-three/fiber';
import { useCursor, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { STATUS_COLORS, fdiFromName, type TeethState, type ToothStatus } from '@/lib/odontogram3d';

/** Modelo anatómico opcional: un .glb cuyas mallas se llamen por su número FDI ("16", "Tooth_16"…). */
export const MODEL_URL = '/models/odontograma.glb';

const SELECTED_COLOR = '#2563eb';
const SELECTED_EMISSIVE = '#1d4ed8';

/** Busca el número FDI en la malla o en sus padres (algunos modelos nombran el grupo y no la malla). */
function fdiOf(obj: THREE.Object3D | null): string | null {
  for (let o = obj; o; o = o.parent) {
    const f = fdiFromName(o.name || '');
    if (f) return f;
  }
  return null;
}

function paint(materials: THREE.Material | THREE.Material[], status: ToothStatus, isSelected: boolean) {
  (Array.isArray(materials) ? materials : [materials]).forEach((mat) => {
    const m = mat as THREE.MeshStandardMaterial;
    if (!m.color) return;
    m.color.set(isSelected ? SELECTED_COLOR : STATUS_COLORS[status]);
    if (m.emissive) {
      m.emissive.set(isSelected ? SELECTED_EMISSIVE : '#000000');
      m.emissiveIntensity = isSelected ? 0.5 : 0;
    }
    const ghost = status === 'missing' && !isSelected;
    if (m.transparent !== ghost) {
      m.transparent = ghost;
      m.needsUpdate = true;
    }
    m.opacity = ghost ? 0.35 : 1;
  });
}

/** Modelo anatómico (.glb). Si el archivo no trae piezas con número FDI, lanza error y se usa la arcada simplificada. */
export function GlbArch({
  teeth,
  selected,
  onSelect,
}: {
  teeth: TeethState;
  selected: string | null;
  onSelect: (fdi: string | null) => void;
}) {
  const { scene } = useGLTF(MODEL_URL);

  const { root, meshes } = useMemo(() => {
    const clone = scene.clone(true);
    const list: { mesh: THREE.Mesh; fdi: string }[] = [];
    clone.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => m.clone()) : mesh.material.clone();
      const fdi = fdiOf(mesh);
      if (fdi) list.push({ mesh, fdi });
    });
    return { root: clone, meshes: list };
  }, [scene]);

  useLayoutEffect(() => {
    meshes.forEach(({ mesh, fdi }) => paint(mesh.material, teeth[fdi] ?? 'healthy', fdi === selected));
  }, [meshes, teeth, selected]);

  const [hovered, setHovered] = useState(false);
  useCursor(hovered);

  // Sin piezas FDI el modelo no sirve: el error lo recoge SceneBoundary y se muestra la arcada simplificada
  if (meshes.length === 0) throw new Error('El modelo 3D no tiene piezas con numeración FDI');

  return (
    <primitive
      object={root}
      scale={1.8}
      position={[0, -0.3, 0]}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        const fdi = fdiOf(e.object);
        if (!fdi) return;
        e.stopPropagation();
        onSelect(fdi);
      }}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => setHovered(!!fdiOf(e.object))}
      onPointerOut={() => setHovered(false)}
    />
  );
}

/** Si el modelo .glb está dañado o no sirve, se muestra la arcada simplificada en vez de romper el visor. */
export class SceneBoundary extends React.Component<{ fallback: React.ReactNode; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    console.warn('[Odontograma 3D] modelo no utilizable, se usa la arcada simplificada:', error.message);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
