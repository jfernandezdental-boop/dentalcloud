'use client';
import { useState } from 'react';
import { ThreeEvent } from '@react-three/fiber';
import { Html, useCursor } from '@react-three/drei';
import * as THREE from 'three';
import { toothKindOf, type ToothStatus } from '@/lib/odontogram3d';
import { crownGeom, dimOf, noRaycast, rootsOf, thread, unitCyl, unitRoot, unitSphere } from './anatomicalGeometry';
import { lookOf, type Look } from './anatomicalLook';

// ───────────── Una pieza ─────────────
function ToothBody({
  fdi,
  upper,
  status,
  look,
  opacity,
  outline,
}: {
  fdi: string;
  upper: boolean;
  status: ToothStatus;
  look: Look;
  opacity: number;
  outline: boolean;
}) {
  const kind = toothKindOf(fdi);
  const d = dimOf(fdi);
  const translucent = look.ghost || opacity < 1;
  const k = d.w / 0.36;

  const enamel = outline ? (
    <meshBasicMaterial color="#60a5fa" side={THREE.BackSide} transparent opacity={0.85} />
  ) : (
    <meshStandardMaterial
      color={look.enamel}
      roughness={look.rough}
      metalness={look.metal}
      emissive={look.emissive}
      emissiveIntensity={look.emissiveI}
      transparent={translucent}
      opacity={look.ghost ? Math.min(opacity, 0.28) : opacity}
      depthWrite={!translucent}
    />
  );
  const rootMat = outline ? (
    enamel
  ) : (
    <meshStandardMaterial
      color={look.root}
      roughness={0.6}
      emissive={look.rootEmissiveI > 0 && !look.emissiveI ? look.rootEmissive : look.emissive}
      emissiveIntensity={look.rootEmissiveI > 0 && !look.emissiveI ? look.rootEmissiveI : look.emissiveI}
      transparent={translucent}
      opacity={look.ghost ? Math.min(opacity, 0.28) : opacity}
      depthWrite={!translucent}
    />
  );
  const metalMat = outline ? (
    enamel
  ) : (
    <meshStandardMaterial
      color="#3b82f6"
      metalness={0.9}
      roughness={0.28}
      emissive={look.emissive}
      emissiveIntensity={look.emissiveI}
    />
  );
  const ray = outline ? noRaycast : undefined;

  // Implante: tornillo de titanio con espiras (sustituye a la pieza natural)
  if (status === 'implant') {
    return (
      <group scale={[k, 1, k]}>
        <mesh geometry={unitCyl()} position={[0, 0.27, 0]} scale={[0.1, 0.55, 0.1]} raycast={ray}>
          {outline ? enamel : <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.3} emissive={look.emissive} emissiveIntensity={look.emissiveI} />}
        </mesh>
        <mesh geometry={unitCyl()} position={[0, 1.1, 0]} scale={[0.085, 1.2, 0.085]} raycast={ray}>
          {metalMat}
        </mesh>
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <mesh
            key={i}
            geometry={thread()}
            position={[0, 0.62 + i * 0.15, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[0.125, 0.125, 0.125]}
            raycast={ray}
          >
            {metalMat}
          </mesh>
        ))}
      </group>
    );
  }

  const roots = rootsOf(fdi, upper, d);
  const posterior = kind === 'premolar' || kind === 'molar';
  const cusps: [number, number, number, number][] =
    kind === 'premolar'
      ? [
          [-d.w * 0.2, 0, d.w * 0.2, d.t * 0.26],
          [d.w * 0.2, 0, d.w * 0.2, d.t * 0.26],
        ]
      : kind === 'molar'
        ? [
            [-d.w * 0.22, -d.t * 0.22, d.w * 0.2, d.t * 0.2],
            [d.w * 0.22, -d.t * 0.22, d.w * 0.2, d.t * 0.2],
            [-d.w * 0.22, d.t * 0.22, d.w * 0.2, d.t * 0.2],
            [d.w * 0.22, d.t * 0.22, d.w * 0.2, d.t * 0.2],
          ]
        : [];

  return (
    <group>
      <mesh geometry={crownGeom(kind)} scale={[d.w, d.h, d.t]} raycast={ray}>
        {enamel}
      </mesh>
      {cusps.map(([cx, cz, rx, rz], i) => (
        <mesh key={i} geometry={unitSphere()} position={[cx, 0.05, cz]} scale={[rx, 0.13, rz]} raycast={ray}>
          {enamel}
        </mesh>
      ))}
      {roots.map((r, i) => (
        <group key={i} position={[r.x, d.h - 0.03, r.z]} rotation={[r.rx, 0, r.rz]}>
          <mesh geometry={unitRoot()} position={[0, d.root / 2, 0]} scale={[r.r, d.root, r.r]} raycast={ray}>
            {rootMat}
          </mesh>
        </group>
      ))}

      {/* Marcas de caries / obturación: en la cara vestibular y, en piezas posteriores, también en la oclusal */}
      {!outline && (status === 'caries' || status === 'filling') && (
        <group>
          <mesh geometry={unitSphere()} position={[0, d.h * 0.42, d.t * 0.5 - 0.01]} scale={[d.w * 0.2, d.h * 0.16, 0.06]}>
            <meshStandardMaterial
              color={status === 'caries' ? '#b91c1c' : '#16a34a'}
              emissive={status === 'caries' ? '#7f1d1d' : '#14532d'}
              emissiveIntensity={0.6}
              roughness={0.5}
            />
          </mesh>
          {posterior && (
            <mesh geometry={unitSphere()} position={[0, 0.03, 0]} scale={[d.w * 0.2, 0.1, d.t * 0.2]}>
              <meshStandardMaterial
                color={status === 'caries' ? '#b91c1c' : '#16a34a'}
                emissive={status === 'caries' ? '#7f1d1d' : '#14532d'}
                emissiveIntensity={0.6}
                roughness={0.5}
              />
            </mesh>
          )}
        </group>
      )}
    </group>
  );
}

export function Tooth({
  fdi,
  upper,
  x,
  z,
  yaw,
  status,
  selected,
  dimmed,
  onSelect,
}: {
  fdi: string;
  upper: boolean;
  x: number;
  z: number;
  yaw: number;
  status: ToothStatus;
  selected: boolean;
  dimmed: boolean;
  onSelect: (fdi: string) => void;
}) {
  const [hovered, setHovered] = useState(false);
  useCursor(hovered);
  const look = lookOf(status, selected, hovered);
  const opacity = dimmed ? 0.22 : 1;
  const d = dimOf(fdi);
  const GAP = 0.22; // semiapertura: separación entre planos oclusales

  return (
    <group
      position={[x, upper ? GAP : -GAP, z]}
      rotation={[0, yaw, 0]}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        onSelect(fdi);
      }}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      {/* Las piezas inferiores son las superiores giradas 180° (corona hacia arriba, raíz hacia abajo) */}
      <group rotation={[0, 0, upper ? 0 : Math.PI]}>
        <ToothBody fdi={fdi} upper={upper} status={status} look={look} opacity={opacity} outline={false} />
        {selected && (
          <group scale={1.07}>
            <ToothBody fdi={fdi} upper={upper} status={status} look={look} opacity={1} outline />
          </group>
        )}
      </group>
      <Html distanceFactor={8} position={[0, upper ? -0.34 : 0.34, d.t * 0.5 + 0.22]} center>
        <div
          className={`pointer-events-none select-none text-[10px] font-semibold ${
            selected ? 'text-blue-300' : dimmed ? 'text-slate-600' : 'text-slate-300'
          }`}
        >
          {fdi}
        </div>
      </Html>
    </group>
  );
}
