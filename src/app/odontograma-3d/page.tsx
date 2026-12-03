import React, { Suspense } from 'react';
import AppLayout from '@/components/AppLayout';
import ClinicDataGate from '@/components/ClinicDataGate';
import Odontogram3DWorkspace from '@/components/odontogram3d/Odontogram3DWorkspace';

export default function Odontograma3DPage() {
  return (
    <AppLayout>
      <ClinicDataGate module="Odontograma 3D">
        <Suspense fallback={<div className="p-6 text-sm text-slate-500">Cargando…</div>}>
          <Odontogram3DWorkspace />
        </Suspense>
      </ClinicDataGate>
    </AppLayout>
  );
}
