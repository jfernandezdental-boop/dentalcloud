'use client';
import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

// ───────────── Cámara: vistas predefinidas y movimiento suave ─────────────
export type Vec3 = [number, number, number];
export type ViewKey = 'threeQuarter' | 'front' | 'upper' | 'lower' | 'right' | 'left';
export type ArchVisibility = 'both' | 'upper' | 'lower';

export const VIEWS: Record<ViewKey, { label: string; pos: Vec3; tgt: Vec3; show: ArchVisibility }> = {
  threeQuarter: { label: 'Vista 3/4', pos: [5.8, 2.8, 7.6], tgt: [0, -0.3, -1.1], show: 'both' },
  front: { label: 'Frontal', pos: [0, 0.6, 10.5], tgt: [0, -0.3, -1.1], show: 'both' },
  upper: { label: 'Oclusal superior', pos: [0, -8.4, 1.4], tgt: [0, 0.2, -1.1], show: 'upper' },
  lower: { label: 'Oclusal inferior', pos: [0, 8.4, 1.4], tgt: [0, -0.2, -1.1], show: 'lower' },
  right: { label: 'Lateral derecha del paciente', pos: [-10, 0.8, -1.1], tgt: [0, -0.3, -1.1], show: 'both' },
  left: { label: 'Lateral izquierda del paciente', pos: [10, 0.8, -1.1], tgt: [0, -0.3, -1.1], show: 'both' },
};
export const VIEW_ORDER: ViewKey[] = ['threeQuarter', 'front', 'upper', 'lower', 'right', 'left'];

export type RigApi = {
  goTo: (pos: Vec3, tgt: Vec3) => void;
  zoom: (factor: number) => void;
  cancel: () => void;
};
export type ControlsRef = React.ElementRef<typeof OrbitControls>;

export function CameraRig({ apiRef, controlsRef }: { apiRef: React.MutableRefObject<RigApi | null>; controlsRef: React.RefObject<ControlsRef | null> }) {
  const { camera } = useThree();
  const goal = useRef<{ pos: THREE.Vector3; tgt: THREE.Vector3 } | null>(null);

  useEffect(() => {
    apiRef.current = {
      goTo: (pos, tgt) => {
        goal.current = { pos: new THREE.Vector3(...pos), tgt: new THREE.Vector3(...tgt) };
      },
      zoom: (factor) => {
        const c = controlsRef.current;
        if (!c) return;
        const dir = camera.position.clone().sub(c.target).multiplyScalar(factor);
        dir.setLength(THREE.MathUtils.clamp(dir.length(), 4, 16));
        goal.current = { pos: c.target.clone().add(dir), tgt: c.target.clone() };
      },
      cancel: () => {
        goal.current = null;
      },
    };
    return () => {
      apiRef.current = null;
    };
  }, [apiRef, camera, controlsRef]);

  useFrame((_, dt) => {
    const g = goal.current;
    const c = controlsRef.current;
    if (!g || !c) return;
    const k = 1 - Math.pow(0.0008, dt);
    camera.position.lerp(g.pos, k);
    c.target.lerp(g.tgt, k);
    c.update();
    if (camera.position.distanceTo(g.pos) < 0.02 && c.target.distanceTo(g.tgt) < 0.02) goal.current = null;
  });
  return null;
}

export function Lights({ k }: { k: number }) {
  return (
    <>
      <ambientLight intensity={0.5 * k} />
      {/* Luz local: evita descargar un HDR de un CDN externo (<Environment />) */}
      <hemisphereLight args={['#dbeafe', '#1e293b', 0.7 * k]} />
      <directionalLight position={[5, 8, 6]} intensity={1.5 * k} />
      <directionalLight position={[-6, 3, -4]} intensity={0.55 * k} color="#93c5fd" />
      <directionalLight position={[0, -6, 4]} intensity={0.35 * k} />
    </>
  );
}
