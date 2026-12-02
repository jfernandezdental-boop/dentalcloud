'use client';
import { Canvas, ThreeEvent } from '@react-three/fiber';
import { OrbitControls, Html, useCursor } from '@react-three/drei';
import { Suspense, useState, useMemo } from 'react';

// Numeración FDI (permanente)
const FDI = [
  // Superior derecha → izquierda
  18,17,16,15,14,13,12,11, 21,22,23,24,25,26,27,28,
  // Inferior izquierda → derecha
  38,37,36,35,34,33,32,31, 41,42,43,44,45,46,47,48
];

function Tooth({
  fdi,
  position,
  selected,
  onSelect,
}: {
  fdi: number;
  position: [number, number, number];
  selected: boolean;
  onSelect: (fdi: number) => void;
}) {
  const [hovered, setHovered] = useState(false);
  useCursor(hovered); // restablece el cursor solo, incluso si el diente se desmonta

  const color = selected ? '#3b82f6' : '#f8fafc'; // azul cuando seleccionado
  const emissive = selected ? '#1d4ed8' : '#000000';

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
      {/* Geometría simple tipo diente (se puede reemplazar por glTF real después) */}
      <boxGeometry args={[0.35, 0.7, 0.35]} />
      <meshStandardMaterial
        color={color}
        emissive={emissive}
        emissiveIntensity={selected ? 0.4 : 0}
        roughness={0.35}
        metalness={0.1}
      />
      {/* Etiqueta FDI */}
      <Html distanceFactor={8} position={[0, 0.55, 0]} center>
        <div className="text-[10px] font-bold text-slate-700 select-none pointer-events-none">
          {fdi}
        </div>
      </Html>
    </mesh>
  );
}

function DentalArch({ selected, onSelect }: { selected: number | null; onSelect: (fdi: number) => void }) {
  const positions = useMemo(() => {
    const pos: Record<number, [number, number, number]> = {};

    // Superior (y = 1.2)
    const upper = [18,17,16,15,14,13,12,11,21,22,23,24,25,26,27,28];
    upper.forEach((fdi, i) => {
      const x = (i - 7.5) * 0.55;
      pos[fdi] = [x, 1.2, 0];
    });

    // Inferior (y = -1.2)
    const lower = [48,47,46,45,44,43,42,41,31,32,33,34,35,36,37,38];
    lower.forEach((fdi, i) => {
      const x = (i - 7.5) * 0.55;
      pos[fdi] = [x, -1.2, 0];
    });

    return pos;
  }, []);

  return (
    <group>
      {FDI.map((fdi) => (
        <Tooth
          key={fdi}
          fdi={fdi}
          position={positions[fdi]}
          selected={selected === fdi}
          onSelect={onSelect}
        />
      ))}
    </group>
  );
}

export default function AdvancedDentalViewer({
  onSelectionChange,
}: {
  /** Opcional: avisa a quien lo use qué pieza FDI quedó seleccionada (null = ninguna). */
  onSelectionChange?: (fdi: number | null) => void;
}) {
  const [selected, setSelected] = useState<number | null>(null);

  const select = (fdi: number | null) => {
    setSelected(fdi);
    onSelectionChange?.(fdi);
  };

  return (
    <div className="relative h-[500px] w-full rounded-xl overflow-hidden border bg-slate-100">
      <Canvas camera={{ position: [0, 0, 9], fov: 42 }}>
        <ambientLight intensity={0.55} />
        {/* Relleno de luz local: reemplaza al <Environment preset="city" />, que descarga un HDR de un CDN externo */}
        <hemisphereLight args={['#ffffff', '#cbd5e1', 0.6]} />
        <directionalLight position={[6, 8, 5]} intensity={1.3} />
        <directionalLight position={[-4, 3, -2]} intensity={0.4} />

        <Suspense fallback={null}>
          <DentalArch selected={selected} onSelect={select} />
        </Suspense>

        <OrbitControls
          enablePan={false}
          minDistance={6}
          maxDistance={14}
          maxPolarAngle={Math.PI / 1.7}
        />
      </Canvas>

      {/* Panel de información */}
      <div className="absolute bottom-4 left-4 right-4 flex justify-between items-center">
        <div className="bg-white/90 backdrop-blur px-4 py-2 rounded-lg shadow text-sm">
          {selected ? (
            <>Diente seleccionado: <span className="font-bold text-blue-600">{selected}</span></>
          ) : (
            <span className="text-slate-500">Haz clic en un diente</span>
          )}
        </div>

        {selected && (
          <button
            onClick={() => select(null)}
            className="bg-slate-800 text-white text-xs px-3 py-1.5 rounded-lg hover:bg-slate-700"
          >
            Limpiar
          </button>
        )}
      </div>
    </div>
  );
}
