'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import {
  RenderingEngine,
  Enums,
  init as csInit,
  metaData,
  getRenderingEngine,
} from '@cornerstonejs/core';
import type { Types } from '@cornerstonejs/core';
import { init as csToolsInit } from '@cornerstonejs/tools';
import cornerstoneDICOMImageLoader from '@cornerstonejs/dicom-image-loader';
import dicomParser from 'dicom-parser';

let cornerstoneReadyPromise: Promise<void> | null = null;

async function ensureCornerstoneInitialized() {
  if (!cornerstoneReadyPromise) {
    cornerstoneReadyPromise = (async () => {
      await csInit();
      await csToolsInit();

      if (cornerstoneDICOMImageLoader.external) {
        cornerstoneDICOMImageLoader.external.dicomParser = dicomParser;
      }

      cornerstoneDICOMImageLoader.init({
        maxWebWorkers: Math.min(navigator.hardwareConcurrency || 2, 4),
      });
    })();
  }
  return cornerstoneReadyPromise;
}

function normalizeImageId(url: string): string {
  const trimmed = url.trim();
  if (
    trimmed.startsWith('wadouri:') ||
    trimmed.startsWith('wadors:') ||
    trimmed.startsWith('dicomfile:')
  ) {
    return trimmed;
  }
  return `wadouri:${trimmed}`;
}

export interface DicomViewerProps {
  imageUrl: string;
  onMetadataLoaded?: (info: {
    modality?: string;
    rows?: number;
    columns?: number;
    patientId?: string;
  }) => void;
}

export default function DicomViewer({ imageUrl, onMetadataLoaded }: DicomViewerProps) {
  const elementRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<RenderingEngine | null>(null);

  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const renderingEngineId = 'dentalDicomEngine';
  const viewportId = 'dentalDicomViewport';

  const handleResetView = useCallback(() => {
    const engine = getRenderingEngine(renderingEngineId);
    const viewport = engine?.getViewport(viewportId) as Types.IStackViewport | undefined;
    if (viewport) {
      viewport.resetCamera();
      viewport.render();
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const element = elementRef.current;

    if (!element || !imageUrl) return;

    async function loadDicom() {
      setReady(false);
      setError(null);

      try {
        await ensureCornerstoneInitialized();
        if (cancelled || !element) return;

        let engine = getRenderingEngine(renderingEngineId);
        if (!engine) {
          engine = new RenderingEngine(renderingEngineId);
        }
        engineRef.current = engine;

        engine.enableElement({
          viewportId,
          element,
          type: Enums.ViewportType.STACK,
          defaultOptions: {
            background: [0, 0, 0] as Types.Point3,
          },
        });

        const viewport = engine.getViewport(viewportId) as Types.IStackViewport;
        const imageId = normalizeImageId(imageUrl);

        await viewport.setStack([imageId], 0);
        if (cancelled) return;

        viewport.resetCamera();
        viewport.render();

        if (onMetadataLoaded) {
          const generalSeriesModule = metaData.get('generalSeriesModule', imageId);
          const imagePixelModule = metaData.get('imagePixelModule', imageId);
          const patientModule = metaData.get('patientModule', imageId);

          onMetadataLoaded({
            modality: generalSeriesModule?.modality,
            rows: imagePixelModule?.rows,
            columns: imagePixelModule?.columns,
            patientId: patientModule?.patientId,
          });
        }

        setReady(true);
      } catch (err) {
        if (!cancelled) {
          console.error('Error cargando DICOM:', err);
          setError('No se pudo cargar o decodificar el archivo DICOM.');
        }
      }
    }

    void loadDicom();

    const resizeObserver = new ResizeObserver(() => {
      const engine = getRenderingEngine(renderingEngineId);
      engine?.resize(true, false);
    });
    resizeObserver.observe(element);

    return () => {
      cancelled = true;
      resizeObserver.disconnect();

      try {
        const engine = getRenderingEngine(renderingEngineId);
        if (engine) {
          engine.disableElement(viewportId);
          engine.destroy();
        }
      } catch {
        // Ignorar errores de limpieza si el contexto ya fue destruido
      }
      engineRef.current = null;
    };
  }, [imageUrl, onMetadataLoaded]);

  return (
    <div className="w-full h-[500px] bg-black rounded-xl overflow-hidden relative border border-slate-800">
      <div
        ref={elementRef}
        className="w-full h-full select-none"
        onContextMenu={(e) => e.preventDefault()}
      />

      {ready && !error && (
        <div className="absolute top-3 right-3 z-10 flex gap-2">
          <button
            type="button"
            onClick={handleResetView}
            className="bg-slate-900/85 hover:bg-slate-800 text-slate-100 text-xs px-3 py-1.5 rounded-lg border border-slate-700 backdrop-blur transition"
          >
            Centrar vista
          </button>
        </div>
      )}

      {!ready && !error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/80 text-slate-200 text-sm">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
          <span>Cargando imagen DICOM...</span>
        </div>
      )}

      {error && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/90 px-4 text-center text-sm text-rose-400">
          {error}
        </div>
      )}
    </div>
  );
}
