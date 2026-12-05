'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { DicomViewerLazy } from '@/components/dicom';

/**
 * Espacio de trabajo mínimo para probar el visor DICOM.
 * imageUrl puede ser una URL pública .dcm o un blob:// temporal tras subir un archivo.
 */
export default function DicomViewerWorkspace() {
  const [url, setUrl] = useState('');
  const [activeUrl, setActiveUrl] = useState('');
  const [meta, setMeta] = useState<{
    modality?: string;
    rows?: number;
    columns?: number;
    patientId?: string;
  } | null>(null);

  function onFile(file: File | null) {
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    setActiveUrl(objectUrl);
    setMeta(null);
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Visor DICOM</h1>
          <p className="text-sm text-muted-foreground">
            Carga un archivo .dcm o pega una URL (wadouri). Motor: Cornerstone3D.
          </p>
        </div>
        <Link
          href="/patient-record"
          className="inline-flex items-center rounded-lg border border-input bg-card px-4 py-2 text-sm font-semibold hover:bg-muted"
        >
          Volver a ficha
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3">
        <input
          type="file"
          accept=".dcm,application/dicom"
          className="text-sm"
          onChange={(e) => onFile(e.target.files?.[0] ?? null)}
        />
        <input
          className="min-w-[240px] flex-1 rounded-lg border border-input bg-background px-3 py-2 text-sm"
          placeholder="https://…/imagen.dcm o wadouri:…"
          value={url.startsWith('blob:') ? '' : url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <button
          type="button"
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          disabled={!url.trim()}
          onClick={() => {
            setActiveUrl(url.trim());
            setMeta(null);
          }}
        >
          Cargar
        </button>
      </div>

      {activeUrl ? (
        <DicomViewerLazy imageUrl={activeUrl} onMetadataLoaded={setMeta} />
      ) : (
        <div className="flex h-[500px] items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-950 text-sm text-slate-400">
          Selecciona un DICOM o introduce una URL para visualizar.
        </div>
      )}

      {meta && (
        <div className="rounded-xl border bg-card p-4 text-sm">
          <div className="mb-1 font-semibold">Metadatos</div>
          <ul className="space-y-0.5 text-muted-foreground">
            <li>Modalidad: {meta.modality || '—'}</li>
            <li>
              Tamaño: {meta.rows || '—'} × {meta.columns || '—'}
            </li>
            <li>Patient ID: {meta.patientId || '—'}</li>
          </ul>
        </div>
      )}
    </div>
  );
}
