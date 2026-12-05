'use client';
import React from 'react';

// ───────────── Interfaz (superposición oscura sobre el lienzo) ─────────────
const ICONS: Record<string, string> = {
  cube: 'M12 2 3 7v10l9 5 9-5V7l-9-5Zm0 0v10m0 0L3 7m9 5 9-5',
  rotate: 'M21 12a9 9 0 1 1-3-6.7M21 4v5h-5',
  zoomIn: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm10 2-4.3-4.3M11 8v6M8 11h6',
  zoomOut: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm10 2-4.3-4.3M8 11h6',
  focus: 'M3 7V5a2 2 0 0 1 2-2h2m10 0h2a2 2 0 0 1 2 2v2m0 10v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M12 8v8M8 12h8',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4V8Zm8 9a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  expand: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  shrink: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0-14v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  tooth:
    'M7 3C4.8 3 3 4.8 3 7c0 2.6 1.2 4.7 1.8 7.5.5 2.3 1.1 6.5 3.1 6.5 1.5 0 1.9-2.8 2.6-5.2.3-1 .8-1.5 1.5-1.5s1.2.5 1.5 1.5c.7 2.4 1.1 5.2 2.6 5.2 2 0 2.6-4.2 3.1-6.5C19.8 11.7 21 9.6 21 7c0-2.2-1.8-4-4-4-1.8 0-3.2 1-5 1s-3.2-1-5-1z',
};

export function Icon({ name, className = 'h-5 w-5' }: { name: keyof typeof ICONS; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

export const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400';

export function RailButton({ icon, label, active, onClick }: { icon: keyof typeof ICONS; label: string; active?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={label}
      className={`flex w-14 flex-col items-center gap-1 rounded-lg px-1 py-2 text-[10px] font-medium transition ${focusRing} ${
        active ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/50' : 'text-slate-300 hover:bg-white/10'
      }`}
    >
      <Icon name={icon} />
      {label}
    </button>
  );
}

export function BarButton({ icon, label, onClick }: { icon: keyof typeof ICONS; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`rounded-lg p-2 text-slate-300 transition hover:bg-white/10 hover:text-white ${focusRing}`}
    >
      <Icon name={icon} />
    </button>
  );
}
