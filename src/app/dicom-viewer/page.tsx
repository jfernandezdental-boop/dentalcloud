import React from 'react';
import AppLayout from '@/components/AppLayout';
import ClinicDataGate from '@/components/ClinicDataGate';
import DicomViewerWorkspace from './DicomViewerWorkspace';

export default function DicomViewerPage() {
  return (
    <AppLayout>
      <ClinicDataGate module="Imágenes DICOM">
        <DicomViewerWorkspace />
      </ClinicDataGate>
    </AppLayout>
  );
}
