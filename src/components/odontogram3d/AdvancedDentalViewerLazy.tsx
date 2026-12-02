'use client';
import React from 'react';
import dynamic from 'next/dynamic';

const box = 'flex h-[500px] w-full items-center justify-center rounded-xl border bg-slate-100 text-sm text-slate-500';

// Carga solo en el navegador (WebGL no existe en el servidor) y solo cuando se abre esta pantalla:
// three.js no aumenta el peso del resto de la aplicación.
const Viewer = dynamic(() => import('./AdvancedDentalViewer'), {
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
          No se pudo iniciar el visor 3D en este dispositivo (requiere WebGL). El resto del sistema no se ve afectado.
        </div>
      );
    }
    return this.props.children;
  }
}

/** Visor 3D aislado: si falla, muestra un aviso en su recuadro y no tumba la pantalla. */
export default function AdvancedDentalViewerLazy(props: { onSelectionChange?: (fdi: number | null) => void }) {
  return (
    <ViewerBoundary>
      <Viewer {...props} />
    </ViewerBoundary>
  );
}
