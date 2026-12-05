'use client';
import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import {
  STATUS_COLORS,
  STATUS_LABELS,
  STATUS_ORDER,
  toothDescription,
  type TeethState,
  type ToothStatus,
} from '@/lib/odontogram3d';
import AnatomicalArch from './AnatomicalArch';
import { GlbArch, MODEL_URL, SceneBoundary } from './GlbArch';
import { CameraRig, Lights, VIEWS, VIEW_ORDER, type ControlsRef, type RigApi, type ViewKey } from './viewerCamera';
import { BarButton, Icon, RailButton, focusRing } from './viewerControls';

export type DentalViewerProps = {
  teeth: TeethState;
  selected: string | null;
  onSelect: (fdi: string | null) => void;
  canEdit?: boolean;
  onStatusChange?: (status: ToothStatus) => void;
};

type Props = Pick<DentalViewerProps, 'teeth' | 'selected' | 'onSelect'>;

export default function ClinicalDentalViewer({ teeth, selected, onSelect, canEdit = false, onStatusChange }: DentalViewerProps) {
  const model = useModelAvailable(MODEL_URL);
  const procedural = model === 'no';

  const wrapRef = useRef<HTMLDivElement>(null);
  const glRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<ControlsRef | null>(null);
  const rigRef = useRef<RigApi | null>(null);

  const [view, setView] = useState<ViewKey>('threeQuarter');
  const [autoRotate, setAutoRotate] = useState(false);
  const [onlyFindings, setOnlyFindings] = useState(false);
  const [light, setLight] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);

  const show = procedural ? VIEWS[view].show : 'both';
  const currentStatus: ToothStatus = (selected && teeth[selected]) || 'healthy';
  const findings = Object.keys(teeth).length;

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === wrapRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const goToView = useCallback(
    (key: ViewKey) => {
      setView(key);
      setAutoRotate(false);
      const v = VIEWS[key];
      rigRef.current?.goTo(v.pos, procedural ? v.tgt : [0, 0, 0]);
    },
    [procedural],
  );

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void wrapRef.current?.requestFullscreen?.();
  };

  /** Guarda la vista actual como PNG con el mismo fondo oscuro del visor. */
  const capture = () => {
    const src = glRef.current?.domElement;
    if (!src) return;
    const out = document.createElement('canvas');
    out.width = src.width;
    out.height = src.height;
    const ctx = out.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#0a1020';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(src, 0, 0);
    const a = document.createElement('a');
    a.href = out.toDataURL('image/png');
    a.download = `odontograma-3d-${new Date().toISOString().slice(0, 10)}.png`;
    a.click();
  };

  const arch = {
    teeth,
    selected,
    onSelect,
    showUpper: show !== 'lower',
    showLower: show !== 'upper',
    onlyFindings,
  };

  return (
    <div
      ref={wrapRef}
      className={`relative w-full overflow-hidden rounded-xl border border-slate-800 text-slate-100 ${fullscreen ? 'h-screen rounded-none' : 'h-[620px]'}`}
      style={{ background: 'radial-gradient(120% 90% at 50% 30%, #14233f 0%, #0a1020 55%, #060912 100%)' }}
    >
      <Canvas
        camera={{ position: VIEWS.threeQuarter.pos, fov: 40 }}
        dpr={[1, 2]}
        gl={{ preserveDrawingBuffer: true, antialias: true }}
        onCreated={({ gl }) => {
          glRef.current = gl;
        }}
        onPointerMissed={() => onSelect(null)}
      >
        <Lights k={light} />
        <Suspense fallback={null}>
          {model === 'yes' && (
            <SceneBoundary fallback={<AnatomicalArch {...arch} />}>
              <GlbArch teeth={teeth} selected={selected} onSelect={onSelect} />
            </SceneBoundary>
          )}
          {procedural && <AnatomicalArch {...arch} />}
        </Suspense>

        <CameraRig apiRef={rigRef} controlsRef={controlsRef} />
        <OrbitControls
          ref={controlsRef}
          enablePan={false}
          minDistance={4}
          maxDistance={16}
          target={VIEWS.threeQuarter.tgt}
          autoRotate={autoRotate}
          autoRotateSpeed={1.4}
          onStart={() => rigRef.current?.cancel()}
        />
      </Canvas>

      {/* Herramientas de vista (izquierda) */}
      <div className="absolute left-3 top-3 flex flex-col gap-1 rounded-xl border border-white/10 bg-slate-900/70 p-1 backdrop-blur-md">
        <RailButton icon="cube" label="Restablecer" onClick={() => goToView('threeQuarter')} />
        <RailButton icon="rotate" label="Girar" active={autoRotate} onClick={() => setAutoRotate((v) => !v)} />
        <RailButton icon="zoomIn" label="Acercar" onClick={() => rigRef.current?.zoom(0.78)} />
        <RailButton icon="zoomOut" label="Alejar" onClick={() => rigRef.current?.zoom(1.28)} />
        <RailButton icon="focus" label="Hallazgos" active={onlyFindings} onClick={() => setOnlyFindings((v) => !v)} />
      </div>

      {findings === 0 && (
        <div className="pointer-events-none absolute right-3 top-3 rounded-lg border border-white/10 bg-slate-900/60 px-3 py-1.5 text-xs text-slate-300 backdrop-blur-md">
          Todas las piezas figuran como sanas
        </div>
      )}

      {/* Ficha de la pieza seleccionada */}
      <div className="absolute inset-x-3 bottom-[52px] sm:left-[84px]">
        <div className="rounded-xl border border-white/10 bg-slate-900/75 p-3 shadow-2xl backdrop-blur-md">
          {selected ? (
            <div className="flex flex-col gap-3 md:flex-row md:items-center">
              <div className="flex min-w-0 items-center gap-3 md:w-[300px] md:shrink-0">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-sky-400/60 text-sky-300">
                  <Icon name="tooth" className="h-7 w-7" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-lg font-semibold leading-tight">
                    Pieza {selected} <span className="text-slate-500">·</span>{' '}
                    <span style={{ color: currentStatus === 'healthy' ? '#e2e8f0' : STATUS_COLORS[currentStatus] }}>
                      {STATUS_LABELS[currentStatus]}
                    </span>
                  </div>
                  <div className="truncate text-xs text-slate-400">{toothDescription(selected)}</div>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Estado de la pieza">
                {STATUS_ORDER.map((status) => {
                  const on = currentStatus === status;
                  return (
                    <button
                      key={status}
                      type="button"
                      disabled={!canEdit || !onStatusChange}
                      onClick={() => onStatusChange?.(status)}
                      aria-pressed={on}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition disabled:cursor-not-allowed disabled:opacity-50 ${focusRing} ${
                        on ? 'border-sky-400 bg-sky-500/20 text-white' : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <span className="h-2.5 w-2.5 rounded-full ring-1 ring-white/30" style={{ background: STATUS_COLORS[status] }} />
                      {STATUS_LABELS[status]}
                    </button>
                  );
                })}
              </div>
              {!canEdit && <span className="text-xs text-slate-500 md:ml-auto">Solo lectura</span>}
            </div>
          ) : (
            <div className="text-sm text-slate-300">Haz clic en una pieza para ver su detalle y cambiar su estado.</div>
          )}
        </div>
      </div>

      {/* Barra inferior: vista, captura, pantalla completa, luz */}
      <div className="absolute inset-x-0 bottom-0 flex h-11 items-center justify-between gap-3 border-t border-white/10 bg-slate-950/70 px-3 backdrop-blur-md">
        <label className="flex items-center gap-2 text-xs text-slate-400">
          Vista
          <select
            value={view}
            onChange={(e) => goToView(e.target.value as ViewKey)}
            className={`rounded-md border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 ${focusRing}`}
          >
            {VIEW_ORDER.map((key) => (
              <option key={key} value={key}>
                {VIEWS[key].label}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center gap-1">
          <BarButton icon="camera" label="Guardar imagen de la vista (PNG)" onClick={capture} />
          <BarButton icon={fullscreen ? 'shrink' : 'expand'} label={fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'} onClick={toggleFullscreen} />
          <label className="ml-1 flex items-center gap-2 text-slate-400">
            <Icon name="sun" className="h-4 w-4" />
            <input
              type="range"
              min={0.5}
              max={1.6}
              step={0.05}
              value={light}
              onChange={(e) => setLight(Number(e.target.value))}
              aria-label="Iluminación"
              className="h-1 w-24 accent-sky-400"
            />
          </label>
        </div>
      </div>
    </div>
  );
}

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
