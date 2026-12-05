'use client';
import { useMemo } from 'react';
import * as THREE from 'three';
import { LOWER_FDI, UPPER_FDI, type TeethState } from '@/lib/odontogram3d';
import { Tooth } from './AnatomicalTooth';
import { layoutArch, noRaycast, type Slot } from './anatomicalGeometry';

/**
 * Arcada anatómica generada por código (no necesita ningún archivo .glb): 32 piezas FDI individuales con
 * forma según su tipo, raíces, encía y aspecto propio por estado clínico.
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

function Gum({ upper, slots }: { upper: boolean; slots: Record<string, Slot> }) {
  const geometry = useMemo(() => {
    const order = (upper ? UPPER_FDI : LOWER_FDI).map(String);
    const pts = order.map((f) => new THREE.Vector3(slots[f].x, 0, slots[f].z));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.4);
    return new THREE.TubeGeometry(curve, 96, 0.15, 10, false);
  }, [upper, slots]);
  const y = upper ? 0.22 + 0.72 : -(0.22 + 0.72);
  return (
    <mesh geometry={geometry} position={[0, y, 0]} raycast={noRaycast}>
      <meshStandardMaterial color="#cf7a88" roughness={0.75} transparent opacity={0.92} />
    </mesh>
  );
}

export default function AnatomicalArch({ teeth, selected, onSelect, showUpper, showLower, onlyFindings }: ArchProps) {
  const upperSlots = useMemo(() => layoutArch(true), []);
  const lowerSlots = useMemo(() => layoutArch(false), []);

  const render = (list: number[], slots: Record<string, Slot>, upper: boolean) =>
    list.map(String).map((fdi) => {
      const status = teeth[fdi] ?? 'healthy';
      return (
        <Tooth
          key={fdi}
          fdi={fdi}
          upper={upper}
          x={slots[fdi].x}
          z={slots[fdi].z}
          yaw={slots[fdi].yaw}
          status={status}
          selected={selected === fdi}
          dimmed={onlyFindings && status === 'healthy' && selected !== fdi}
          onSelect={onSelect}
        />
      );
    });

  return (
    <group>
      {showUpper && (
        <group>
          <Gum upper slots={upperSlots} />
          {render(UPPER_FDI, upperSlots, true)}
        </group>
      )}
      {showLower && (
        <group>
          <Gum upper={false} slots={lowerSlots} />
          {render(LOWER_FDI, lowerSlots, false)}
        </group>
      )}
    </group>
  );
}
