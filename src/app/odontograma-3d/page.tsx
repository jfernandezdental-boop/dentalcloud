import React from 'react';
import AppLayout from '@/components/AppLayout';
import AdvancedDentalViewerLazy from '@/components/odontogram3d/AdvancedDentalViewerLazy';

export default function Odontograma3DPage() {
  return (
    <AppLayout>
      <div className="mx-auto max-w-5xl p-6">
        <h1 className="text-xl font-bold">Odontograma 3D · vista previa</h1>
        <p className="mb-4 mt-1 text-sm text-slate-500">
          Selecciona una pieza (numeración FDI) y gira la arcada con el mouse. Por ahora es solo visual: no guarda hallazgos.
        </p>
        <AdvancedDentalViewerLazy />
      </div>
    </AppLayout>
  );
}
