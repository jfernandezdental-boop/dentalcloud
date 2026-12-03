'use client';
import React, { Suspense, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Canvas, ThreeEvent } from '@react-three/fiber';
import { Html, OrbitControls, useCursor, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import {
  LOWER_FDI,
  STATUS_COLORS,
  UPPER_FDI,
  fdiFromName,
  type TeethState,
  type ToothStatus,
} from '@/lib/odontogram3d';

/** Modelo anatómico opcional: un .glb cuyas mallas se llamen por su número FDI ("16", "Tooth_16"…). */
export const MODEL_URL = '/models/odontograma.glb';

type Props = {
  teeth: TeethState;
  selected: string | null;
  onSelect: (fdi: string | null) => void;
};

const SELECTED_COLOR = '#2563eb';
const SELECTED_EMISSIVE = '#1d4ed8';

function useModelAvailable(url: string): 'checking' | 'yes' | 'no' {
  const [state, setState] = useState<'checking' | 'yes' | 'no'>('checking');
  useEffect(() => {
    let alive = true;
    fetch(url, { method: 'HEAD' })
      .then((r) => {
        const type = r.headers.get('content-type') || '';
        if (alive) setState(r.ok && !type.includes('text/html') ? 'yes' : 'no');
      })
      .catch(() => alive && setState('no'));
    return () => {
      alive = false;
    };
  }, [url]);
  return state;
}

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
    // Pieza ausente: translúcida, pero sigue siendo seleccionable para poder cambiarla
    const ghost = status === 'missing' && !isSelected;
    if (m.transparent !== ghost) {
      m.transparent = ghost;
      m.needsUpdate = true;
    }
    m.opacity = ghost ? 0.35 : 1;
  });
}

/** Modelo anatómico (.glb). Si el archivo no trae piezas con número FDI, lanza error y se usa la arcada simplificada. */
function GlbArch({ teeth, selected, onSelect }: Props) {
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

function Tooth({
  fdi,
  position,
  status,
  selected,
  onSelect,
}: {
  fdi: string;
  position: [number, number, number];
  status: ToothStatus;
  selected: boolean;
  onSelect: (fdi: string) => void;
}) {
  const [hovered, setHovered] = useState(false);
  useCursor(hovered);
  const ghost = status === 'missing' && !selected;

  return (
    <mesh
      position={position}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        onSelect(fdi);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      <boxGeometry args={[0.35, 0.7, 0.35]} />
      <meshStandardMaterial
        color={selected ? SELECTED_COLOR : STATUS_COLORS[status]}
        emissive={selected ? SELECTED_EMISSIVE : '#000000'}
        emissiveIntensity={selected ? 0.5 : 0}
        transparent={ghost}
        opacity={ghost ? 0.35 : 1}
        roughness={0.35}
        metalness={0.1}
      />
      <Html distanceFactor={8} position={[0, 0.55, 0]} center>
        <div className="pointer-events-none select-none text-[10px] font-bold text-slate-700">{fdi}</div>
      </Html>
    </mesh>
  );
}

/** Arcada simplificada (32 piezas FDI individuales): se usa mientras no exista el modelo .glb. */
function SimpleArch({ teeth, selected, onSelect }: Props) {
  const positions = useMemo(() => {
    const pos: Record<string, [number, number, number]> = {};
    UPPER_FDI.forEach((fdi, i) => (pos[String(fdi)] = [(i - 7.5) * 0.55, 1.2, 0]));
    LOWER_FDI.forEach((fdi, i) => (pos[String(fdi)] = [(i - 7.5) * 0.55, -1.2, 0]));
    return pos;
  }, []);

  return (
    <group>
      {Object.keys(positions).map((fdi) => (
        <Tooth
          key={fdi}
          fdi={fdi}
          position={positions[fdi]}
          status={teeth[fdi] ?? 'healthy'}
          selected={selected === fdi}
          onSelect={onSelect}
        />
      ))}
    </group>
  );
}

/** Si el modelo .glb está dañado o no sirve, se muestra la arcada simplificada en vez de romper el visor. */
class SceneBoundary extends React.Component<{ fallback: React.ReactNode; children: React.ReactNode }, { failed: boolean }> {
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

export default function ClinicalDentalViewer(props: Props) {
  const model = useModelAvailable(MODEL_URL);
  const simple = <SimpleArch {...props} />;

  return (
    <div className="relative h-[460px] w-full overflow-hidden rounded-xl border bg-slate-100">
      <Canvas camera={{ position: [0, 0.6, 9], fov: 42 }} onPointerMissed={() => props.onSelect(null)}>
        <ambientLight intensity={0.55} />
        {/* Luz local: reemplaza a <Environment preset="city" />, que descarga un HDR de un CDN externo */}
        <hemisphereLight args={['#ffffff', '#cbd5e1', 0.6]} />
        <directionalLight position={[5, 8, 5]} intensity={1.3} />
        <directionalLight position={[-4, 2, -3]} intensity={0.35} />

        <Suspense fallback={null}>
          {model === 'yes' && (
            <SceneBoundary fallback={simple}>
              <GlbArch {...props} />
            </SceneBoundary>
          )}
          {model === 'no' && simple}
        </Suspense>

        <OrbitControls enablePan={false} minDistance={5} maxDistance={14} target={[0, 0, 0]} />
      </Canvas>

      {model === 'no' && (
        <div className="pointer-events-none absolute left-3 top-3 rounded-md bg-white/90 px-2.5 py-1 text-[11px] text-slate-500 shadow-sm">
          Modelo simplificado · agrega <code>public/models/odontograma.glb</code> para ver el modelo anatómico
        </div>
      )}
    </div>
  );
}
