'use client';
import React from 'react';
import dynamic from 'next/dynamic';
import type { DentalViewerProps } from './ClinicalDentalViewer';

const box = 'flex h-[620px] w-full items-center justify-center rounded-xl border border-slate-800 bg-slate-950 text-sm text-slate-400';

// Se carga solo en el navegador (WebGL no existe en el servidor) y solo al abrir esta pantalla:
// three.js no aumenta el peso del resto del sistema.
const Viewer = dynamic(() => import('./ClinicalDentalViewer'), {
  ssr: false,
  loading: () => <div className={box}>Cargando visor 3D…</div>,
});

class ViewerBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) {
      return (
        <div className={box}>
          No se pudo iniciar el visor 3D en este dispositivo (requiere WebGL). El odontograma normal sigue disponible.
        </div>
      );
    }
    return this.props.children;
  }
}

/** Visor 3D aislado: si falla, muestra un aviso en su recuadro y no tumba la pantalla. */
export default function ClinicalDentalViewerLazy(props: DentalViewerProps) {
  return (
    <ViewerBoundary>
      <Viewer {...props} />
    </ViewerBoundary>
  );
}
