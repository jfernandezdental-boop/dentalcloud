'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import type { DicomViewerProps } from './DicomViewer';

const box =
  'flex h-[500px] w-full items-center justify-center rounded-xl border border-slate-800 bg-black text-sm text-slate-400';

const Viewer = dynamic(() => import('./DicomViewer'), {
  ssr: false,
  loading: () => <div className={box}>Cargando visor DICOM…</div>,
});

class ViewerBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) {
      return (
        <div className={box}>
          No se pudo iniciar el visor DICOM en este dispositivo (WebGL / decodificador).
        </div>
      );
    }
    return this.props.children;
  }
}

/** Visor DICOM aislado: no tumba la pantalla si falla. */
export default function DicomViewerLazy(props: DicomViewerProps) {
  return (
    <ViewerBoundary>
      <Viewer {...props} />
    </ViewerBoundary>
  );
}
