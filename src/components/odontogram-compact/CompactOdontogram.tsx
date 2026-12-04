'use client';

import React, { useMemo, useState } from 'react';
import {
  ChartState,
  GradeMap,
  OdontogramData,
  Surface,
  ToolId,
  applyTool,
  buildFindings,
  countFindings,
  emptyData,
  getTool,
  upperPermanent,
  lowerPermanent,
} from '@/lib/odontogram';
import Tooth from '@/app/interactive-odontogram/components/Tooth';

interface CompactOdontogramProps {
  /** Datos actuales del odontograma */
  data?: OdontogramData;
  /** Solo lectura (ej. vista de ficha) */
  readOnly?: boolean;
  /** Callback cuando cambia el chart */
  onChange?: (next: OdontogramData) => void;
  /** Mostrar panel de sugerencias IA */
  showAiSuggestions?: boolean;
  className?: string;
}

const SURFACE_TOOLS: ToolId[] = ['caries', 'obturado'];
const TOOTH_TOOLS: ToolId[] = [
  'corona-indicada',
  'corona-realizada',
  'endodoncia-por-realizar',
  'endodoncia-realizada',
  'extraccion-indicada',
  'implante',
  'brackets',
  'ausente',
];

function AiSuggestions({ chart }: { chart: ChartState }) {
  const findings = useMemo(() => buildFindings(chart), [chart]);
  const suggestions = useMemo(() => {
    const list: string[] = [];
    const cariesCount = findings.filter((f) => f.toolId === 'caries').length;
    const endoPending = findings.filter((f) => f.toolId === 'endodoncia-por-realizar').length;
    const crownsPending = findings.filter((f) => f.toolId === 'corona-indicada').length;
    const extractions = findings.filter((f) => f.toolId === 'extraccion-indicada').length;

    if (cariesCount >= 3) {
      list.push(`Se detectaron ${cariesCount} caries. Considerar plan de restauraciones prioritarias y control de higiene.`);
    } else if (cariesCount > 0) {
      list.push(`${cariesCount} caries activa(s). Valorar restauración y sellantes preventivos en piezas vecinas.`);
    }
    if (endoPending > 0) {
      list.push(`${endoPending} endodoncia(s) pendiente(s). Revisar radiografías y síntomas antes de iniciar tratamiento.`);
    }
    if (crownsPending > 0) {
      list.push(`${crownsPending} corona(s) indicada(s). Confirmar preparación y material con el paciente.`);
    }
    if (extractions > 0) {
      list.push(`${extractions} extracción(es) indicada(s). Evaluar necesidad de reemplazo protésico o implante.`);
    }
    if (list.length === 0 && findings.length > 0) {
      list.push('Hallazgos registrados. Revisar detalle por pieza y generar proforma si corresponde.');
    }
    if (list.length === 0) {
      list.push('Sin hallazgos relevantes. Odontograma dentro de parámetros normales.');
    }
    return list;
  }, [findings]);

  return (
    <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-primary">Sugerencias automáticas</p>
      <ul className="space-y-1.5">
        {suggestions.map((s, i) => (
          <li key={i} className="text-xs leading-relaxed text-foreground/90">
            • {s}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[10px] text-muted-foreground">
        Reglas sobre los hallazgos del odontograma (no usa inteligencia artificial externa). No sustituye criterio clínico.
      </p>
    </div>
  );
}

export default function CompactOdontogram({
  data: externalData,
  readOnly = false,
  onChange,
  showAiSuggestions = true,
  className = '',
}: CompactOdontogramProps) {
  const [internalData, setInternalData] = useState<OdontogramData>(emptyData());
  const [selected, setSelected] = useState<number | null>(null);
  const [tool, setTool] = useState<ToolId>('caries');

  const data = externalData ?? internalData;
  const setData = (next: OdontogramData) => {
    if (externalData && onChange) onChange(next);
    else setInternalData(next);
  };

  const apply = (tooth: number, surface?: Surface) => {
    if (readOnly) return;
    setSelected(tooth);
    const chart = applyTool(data.chart, tool, tooth, surface);
    if (chart === data.chart) return;
    setData({ ...data, chart });
  };

  const findingsCount = countFindings(data.chart);

  const row = (teeth: number[], size: number) => {
    const half = teeth.length / 2;
    const render = (n: number) => (
      <Tooth
        key={n}
        number={n}
        state={data.chart[String(n)]}
        size={size}
        selected={selected === n}
        onApply={apply}
        onHover={() => {}}
      />
    );
    return (
      <div className="flex items-end justify-center gap-1">
        <div className="flex gap-0.5">{teeth.slice(0, half).map(render)}</div>
        <div className="w-2" />
        <div className="flex gap-0.5">{teeth.slice(half).map(render)}</div>
      </div>
    );
  };

  return (
    <div className={`space-y-3 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold">Odontograma</h3>
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
            {findingsCount} hallazgos
          </span>
        </div>

        {!readOnly && (
          <div className="flex flex-wrap gap-1">
            {[...SURFACE_TOOLS, ...TOOTH_TOOLS].map((id) => {
              const t = getTool(id);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTool(id)}
                  className={`rounded-md border px-2 py-1 text-[10px] font-medium transition ${
                    tool === id
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-input bg-card hover:bg-muted'
                  }`}
                >
                  {t.label.split(' ')[0]}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-background p-3">
        <div className="mx-auto w-fit min-w-[640px] space-y-2">
          {row(upperPermanent, 32)}
          {row(lowerPermanent, 32)}
        </div>
      </div>

      {selected && (
        <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs">
          Pieza seleccionada: <strong>{selected}</strong>
          {!readOnly && (
            <button
              type="button"
              className="ml-3 text-muted-foreground hover:text-foreground"
              onClick={() => setSelected(null)}
            >
              Limpiar
            </button>
          )}
        </div>
      )}

      {showAiSuggestions && <AiSuggestions chart={data.chart} />}
    </div>
  );
}
