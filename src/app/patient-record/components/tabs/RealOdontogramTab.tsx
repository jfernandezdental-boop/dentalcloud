'use client';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Toast from '@/components/ui/Toast';
import { useAuth } from '@/components/AuthProvider';
import { getSupabase } from '@/lib/supabase/client';
import { CompactOdontogram } from '@/components/odontogram-compact';
import { OdontogramData, cloneData, countFindings, emptyData, initialData } from '@/lib/odontogram';

type Rev = { id: string; label: string; note: string; doctor: string; findings: number; at: string; data: OdontogramData };

const fieldCls = 'rounded-lg border border-input bg-card px-3 py-2 text-sm';
const fmt = (iso: string) =>
  new Date(iso).toLocaleString('es', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

// Mismo formato que guarda el odontograma completo (tabla odontogram_revisions)
function parseData(raw: unknown): OdontogramData {
  if (!raw || typeof raw !== 'object') return emptyData();
  const o = raw as Partial<OdontogramData>;
  return {
    chart: (o.chart && typeof o.chart === 'object' ? o.chart : {}) as OdontogramData['chart'],
    recession: (o.recession && typeof o.recession === 'object' ? o.recession : {}) as OdontogramData['recession'],
    mobility: (o.mobility && typeof o.mobility === 'object' ? o.mobility : {}) as OdontogramData['mobility'],
  };
}

const sameData = (a: OdontogramData, b: OdontogramData) => JSON.stringify(a) === JSON.stringify(b);

/** Odontograma compacto dentro de la ficha: carga la última revisión del paciente y guarda revisiones nuevas. */
export default function RealOdontogramTab({ patientId }: { patientId: string }) {
  const { user } = useAuth();
  const demo = !!user?.clinicIsDemo;

  const [revisions, setRevisions] = useState<Rev[]>([]);
  const [draft, setDraft] = useState<OdontogramData>(demo ? cloneData(initialData) : emptyData());
  const [baseline, setBaseline] = useState<OdontogramData>(demo ? cloneData(initialData) : emptyData());
  const [viewingId, setViewingId] = useState(''); // '' = revisión de trabajo (editable)
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(!demo);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' | 'info' } | null>(null);
  const seq = useRef(0);

  const load = useCallback(async () => {
    if (demo) return;
    const mine = ++seq.current;
    setLoading(true);
    const { data: rows, error } = await getSupabase()
      .from('odontogram_revisions')
      .select('id, label, note, findings, doctor_name, created_at, chart, recession, mobility, data')
      .eq('patient_id', patientId)
      .order('created_at', { ascending: false })
      .limit(30);
    if (mine !== seq.current) return;
    setLoading(false);
    if (error) {
      setToast({ message: `No se pudo cargar el odontograma: ${error.message}`, tone: 'error' });
      return;
    }
    const list: Rev[] = ((rows as Record<string, unknown>[]) || []).map((r, i, all) => {
      const data =
        r.data != null
          ? parseData(r.data)
          : parseData({ chart: r.chart, recession: r.recession, mobility: r.mobility });
      return {
        id: String(r.id),
        label: String(r.label || `Revisión ${all.length - i}`),
        note: String(r.note || ''),
        doctor: String(r.doctor_name || '—'),
        findings: Number(r.findings ?? countFindings(data.chart)),
        at: String(r.created_at || new Date().toISOString()),
        data,
      };
    });
    const latest = list[0]?.data ?? emptyData();
    setRevisions(list);
    setDraft(cloneData(latest));
    setBaseline(cloneData(latest));
    setViewingId('');
  }, [demo, patientId]);

  useEffect(() => {
    void load();
  }, [load]);

  const readOnly = viewingId !== '';
  const shown = readOnly ? revisions.find((r) => r.id === viewingId)?.data ?? draft : draft;
  const dirty = !readOnly && !sameData(draft, baseline);

  function viewRevision(id: string) {
    if (dirty && !window.confirm('Hay cambios sin guardar. ¿Ver otra revisión y descartarlos?')) return;
    if (!id) {
      const latest = revisions[0]?.data ?? emptyData();
      setDraft(cloneData(latest));
      setBaseline(cloneData(latest));
    }
    setViewingId(id);
  }

  function continueFromHere() {
    const rev = revisions.find((r) => r.id === viewingId);
    if (rev) setDraft(cloneData(rev.data));
    setBaseline(cloneData(revisions[0]?.data ?? emptyData()));
    setViewingId('');
    setToast({ message: 'Editando una revisión nueva a partir de la que veías.', tone: 'info' });
  }

  async function save() {
    if (demo) return setToast({ message: 'Modo demostración: los cambios no se guardan.', tone: 'info' });
    if (!user?.clinicId) return;
    if (!dirty) return setToast({ message: 'No hay cambios que guardar.', tone: 'info' });
    setSaving(true);
    const payload = {
      clinic_id: user.clinicId,
      patient_id: patientId,
      label: `Revisión ${revisions.length + 1}`,
      note: note.trim() || null,
      findings: countFindings(draft.chart),
      doctor_name: user.fullName || null,
      chart: draft.chart,
      recession: draft.recession,
      mobility: draft.mobility,
      data: cloneData(draft),
    };
    const sb = getSupabase();
    let ins = await sb.from('odontogram_revisions').insert(payload).select('id').maybeSingle();
    if (ins.error && /chart|recession|mobility|column/i.test(ins.error.message || '')) {
      // Base sin las columnas sueltas: se guarda igual el odontograma completo en `data`
      const { chart: _c, recession: _r, mobility: _m, ...slim } = payload;
      ins = await sb.from('odontogram_revisions').insert(slim).select('id').maybeSingle();
    }
    setSaving(false);
    if (ins.error) return setToast({ message: `No se pudo guardar: ${ins.error.message}`, tone: 'error' });
    setNote('');
    setToast({ message: 'Revisión guardada y vinculada al paciente.', tone: 'success' });
    await load();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {!demo && (
            <select className={`${fieldCls} min-w-[240px]`} value={viewingId} onChange={(e) => viewRevision(e.target.value)}>
              <option value="">Revisión de trabajo (editable)</option>
              {revisions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label} · {fmt(r.at)} · {r.doctor}
                </option>
              ))}
            </select>
          )}
          {loading && <span className="text-sm text-muted-foreground">Cargando…</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/interactive-odontogram?patient=${patientId}`}
            className="inline-flex items-center rounded-lg border border-input bg-card px-3 py-2 text-sm font-semibold hover:bg-muted"
          >
            Abrir odontograma completo
          </Link>
          <Link
            href={`/odontograma-3d?patient=${patientId}`}
            className="inline-flex items-center rounded-lg border border-input bg-card px-3 py-2 text-sm font-semibold hover:bg-muted"
          >
            Ver en 3D
          </Link>
        </div>
      </div>

      {demo && (
        <div className="rounded-lg border bg-muted px-4 py-2 text-sm">
          Modo demostración: se muestran datos de ejemplo y los cambios no se guardan.
        </div>
      )}
      {readOnly && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm">
          <span>Estás viendo una revisión anterior: no se puede editar.</span>
          <button type="button" className="font-semibold underline" onClick={continueFromHere}>
            Continuar desde aquí
          </button>
        </div>
      )}

      <CompactOdontogram data={shown} readOnly={readOnly} onChange={setDraft} />

      <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-3">
        <textarea
          className={`${fieldCls} min-w-[240px] flex-1`}
          rows={2}
          placeholder="Nota de la revisión (opcional)"
          value={note}
          disabled={readOnly}
          onChange={(e) => setNote(e.target.value)}
        />
        <div className="flex flex-col items-end gap-1">
          <span className="text-xs text-muted-foreground">{dirty ? 'Hay cambios sin guardar.' : 'Sin cambios pendientes.'}</span>
          <button
            type="button"
            disabled={saving || readOnly || !dirty}
            onClick={save}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? 'Guardando…' : 'Guardar como nueva revisión'}
          </button>
        </div>
      </div>

      {toast && <Toast message={toast.message} tone={toast.tone} onDone={() => setToast(null)} />}
    </div>
  );
}
