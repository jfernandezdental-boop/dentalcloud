'use client';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { getSupabase } from '@/lib/supabase/client';
import { matchesQuery } from '@/lib/searchText';
import Toast from '@/components/ui/Toast';
import ClinicalDentalViewerLazy from './ClinicalDentalViewerLazy';
import {
  DEMO_TEETH,
  STATUS_COLORS,
  STATUS_LABELS,
  STATUS_ORDER,
  sanitizeTeeth,
  summarizeTeeth,
  teethEqual,
  type TeethState,
  type ToothStatus,
} from '@/lib/odontogram3d';

type PatientRow = { id: string; first_name: string; last_name: string; cedula: string | null; history_number: string | null };
type Revision = { id: string; taken_at: string; note: string | null; doctor_name: string | null; teeth: unknown };

const fieldCls = 'rounded-lg border border-input bg-card px-3 py-2 text-sm';
const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString('es', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function Odontogram3DWorkspace() {
  const { user } = useAuth();
  const demo = !!user?.clinicIsDemo;
  const clinicId = user?.clinicId || null;
  const params = useSearchParams();
  const urlPatient = params.get('patient');

  const [patients, setPatients] = useState<PatientRow[]>([]);
  const [query, setQuery] = useState('');
  const [patientId, setPatientId] = useState('');
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [viewingId, setViewingId] = useState(''); // '' = revisión de trabajo (editable)
  const [teeth, setTeeth] = useState<TeethState>(demo ? DEMO_TEETH : {});
  const [baseline, setBaseline] = useState<TeethState>(demo ? DEMO_TEETH : {});
  const [selected, setSelected] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [doctor, setDoctor] = useState<{ id: string; full_name: string } | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' | 'info' } | null>(null);
  const loadSeq = useRef(0);

  const readOnly = viewingId !== '';
  const dirty = !teethEqual(teeth, baseline);
  const selectedPatient = patients.find((p) => p.id === patientId) || null;

  // Pacientes de la clínica (el RLS ya limita a la clínica del usuario)
  useEffect(() => {
    if (demo || !clinicId) return;
    let alive = true;
    getSupabase()
      .from('patients')
      .select('id, first_name, last_name, cedula, history_number')
      .eq('clinic_id', clinicId)
      .eq('active', true)
      .order('last_name')
      .then(({ data, error }) => {
        if (!alive) return;
        if (error) setToast({ message: `No se pudieron cargar los pacientes: ${error.message}`, tone: 'error' });
        else setPatients((data as PatientRow[]) || []);
      });
    return () => {
      alive = false;
    };
  }, [demo, clinicId]);

  // Fila de doctor del usuario (para firmar la revisión), si la tiene
  useEffect(() => {
    if (demo || !clinicId || !user?.id) return;
    let alive = true;
    getSupabase()
      .from('doctors')
      .select('id, full_name')
      .eq('clinic_id', clinicId)
      .eq('profile_id', user.id)
      .eq('active', true)
      .limit(1)
      .then(({ data }) => {
        if (alive) setDoctor(((data as { id: string; full_name: string }[]) || [])[0] || null);
      });
    return () => {
      alive = false;
    };
  }, [demo, clinicId, user?.id]);

  const loadPatient = useCallback(async (pid: string) => {
    const seq = ++loadSeq.current;
    setPatientId(pid);
    setSelected(null);
    setViewingId('');
    setNote('');
    if (!pid) {
      setRevisions([]);
      setTeeth({});
      setBaseline({});
      return;
    }
    setLoading(true);
    const { data, error } = await getSupabase()
      .from('odontogram3d_revisions')
      .select('id, taken_at, note, doctor_name, teeth')
      .eq('patient_id', pid)
      .order('taken_at', { ascending: false })
      .limit(50);
    if (seq !== loadSeq.current) return;
    setLoading(false);
    if (error) {
      setToast({ message: `No se pudo cargar el odontograma 3D: ${error.message}`, tone: 'error' });
      setRevisions([]);
      setTeeth({});
      setBaseline({});
      return;
    }
    const list = (data as Revision[]) || [];
    const latest = sanitizeTeeth(list[0]?.teeth);
    setRevisions(list);
    setTeeth(latest);
    setBaseline(latest);
  }, []);

  // Paciente que llega por enlace (?patient=ID), p. ej. desde la ficha
  useEffect(() => {
    if (urlPatient && patients.some((p) => p.id === urlPatient) && patientId !== urlPatient) void loadPatient(urlPatient);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlPatient, patients]);

  const filteredPatients = useMemo(
    () =>
      patients.filter((p) =>
        matchesQuery(query, `${p.first_name} ${p.last_name} ${p.history_number || ''}`, p.cedula),
      ),
    [patients, query],
  );

  function changePatient(pid: string) {
    if (dirty && !window.confirm('Hay cambios sin guardar en este odontograma. ¿Cambiar de paciente y descartarlos?')) return;
    void loadPatient(pid);
  }

  function changeStatus(status: ToothStatus) {
    if (!selected || readOnly) return;
    setTeeth((prev) => {
      const next = { ...prev };
      if (status === 'healthy') delete next[selected];
      else next[selected] = status;
      return next;
    });
  }

  function viewRevision(id: string) {
    if (!id) {
      // volver a la revisión de trabajo, partiendo de la última guardada
      const latest = sanitizeTeeth(revisions[0]?.teeth);
      setViewingId('');
      setTeeth(latest);
      setBaseline(latest);
      setSelected(null);
      return;
    }
    if (dirty && !window.confirm('Hay cambios sin guardar. ¿Ver otra revisión y descartarlos?')) return;
    const rev = revisions.find((r) => r.id === id);
    if (!rev) return;
    setViewingId(id);
    setTeeth(sanitizeTeeth(rev.teeth));
    setSelected(null);
    setToast({ message: `Mostrando la revisión del ${fmtDate(rev.taken_at)} en modo solo lectura`, tone: 'info' });
  }

  function continueFromHere() {
    // Edita una revisión nueva a partir de lo que se está viendo; al guardar queda con la fecha y hora de hoy
    setViewingId('');
    setBaseline({});
    setToast({ message: 'Editando una revisión nueva a partir de la que veías.', tone: 'info' });
  }

  async function save() {
    if (demo) return setToast({ message: 'Modo demostración: los cambios no se guardan.', tone: 'info' });
    if (!clinicId || !patientId) return setToast({ message: 'Selecciona un paciente primero.', tone: 'error' });
    if (!dirty) return setToast({ message: 'No hay cambios que guardar.', tone: 'info' });
    setSaving(true);
    const { data, error } = await getSupabase()
      .from('odontogram3d_revisions')
      .insert({
        clinic_id: clinicId,
        patient_id: patientId,
        doctor_id: doctor?.id ?? null,
        doctor_name: doctor?.full_name || user?.fullName || null,
        teeth: sanitizeTeeth(teeth),
        note: note.trim() || null,
      })
      .select('id, taken_at, note, doctor_name, teeth')
      .single();
    setSaving(false);
    if (error || !data) {
      setToast({ message: `No se pudo guardar: ${error?.message || 'error desconocido'}`, tone: 'error' });
      return;
    }
    const row = data as Revision;
    setRevisions((prev) => [row, ...prev]);
    setBaseline(sanitizeTeeth(row.teeth));
    setViewingId('');
    setNote('');
    setToast({ message: 'Revisión guardada en el historial del paciente.', tone: 'success' });
  }

  const summary = summarizeTeeth(teeth);
  const currentStatus: ToothStatus = (selected && teeth[selected]) || 'healthy';
  const canEdit = !readOnly && (demo || !!patientId);

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Odontograma 3D</h1>
          <p className="text-sm text-muted-foreground">
            Selecciona un paciente, marca el estado de cada pieza (numeración FDI) y guarda la revisión en su historial.
            Es independiente del odontograma normal.
          </p>
        </div>
        <Link
          href="/interactive-odontogram"
          className="inline-flex items-center rounded-lg border border-input bg-card px-4 py-2 text-sm font-semibold hover:bg-muted"
        >
          Ver odontograma normal
        </Link>
      </div>

      {demo ? (
        <div className="rounded-lg border bg-muted px-4 py-2 text-sm">
          Modo demostración: se muestran datos de ejemplo y los cambios no se guardan.
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3">
          <input
            className={`${fieldCls} w-64`}
            placeholder="Buscar paciente por nombre o documento…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select className={`${fieldCls} min-w-[240px]`} value={patientId} onChange={(e) => changePatient(e.target.value)}>
            <option value="">{filteredPatients.length ? 'Selecciona un paciente…' : 'Sin pacientes para esa búsqueda'}</option>
            {filteredPatients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.first_name} {p.last_name}
                {p.cedula ? ` · ${p.cedula}` : ''}
              </option>
            ))}
          </select>
          {patientId && (
            <select
              className={`${fieldCls} min-w-[240px]`}
              value={viewingId}
              onChange={(e) => viewRevision(e.target.value)}
            >
              <option value="">Revisión de trabajo (editable)</option>
              {revisions.map((r) => (
                <option key={r.id} value={r.id}>
                  {fmtDate(r.taken_at)}
                  {r.doctor_name ? ` · ${r.doctor_name}` : ''}
                </option>
              ))}
            </select>
          )}
          {loading && <span className="text-sm text-muted-foreground">Cargando…</span>}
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

      {!demo && !patientId ? (
        <div className="flex h-[300px] items-center justify-center rounded-xl border bg-card text-sm text-muted-foreground">
          Elige un paciente para ver y registrar su odontograma 3D.
        </div>
      ) : (
        <>
          <ClinicalDentalViewerLazy teeth={teeth} selected={selected} onSelect={setSelected} />

          <div className="rounded-xl border bg-card p-4">
            <div className="mb-3 text-sm">
              {selected ? (
                <>
                  <span className="font-semibold">Pieza {selected}</span>
                  <span className="mx-2 text-muted-foreground">|</span>
                  <span className="font-medium text-primary">{STATUS_LABELS[currentStatus]}</span>
                </>
              ) : (
                <span className="text-muted-foreground">Haz clic en una pieza para cambiar su estado</span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {STATUS_ORDER.map((status) => (
                <button
                  key={status}
                  type="button"
                  disabled={!selected || !canEdit}
                  onClick={() => changeStatus(status)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition disabled:cursor-not-allowed disabled:opacity-50 ${
                    selected && currentStatus === status
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'bg-card hover:bg-muted'
                  }`}
                >
                  <span className="h-3 w-3 rounded-full border border-slate-300" style={{ background: STATUS_COLORS[status] }} />
                  {STATUS_LABELS[status]}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border bg-card p-4">
              <div className="mb-2 text-sm font-semibold">Resumen del diagnóstico</div>
              {summary.length === 0 ? (
                <p className="text-sm text-muted-foreground">Todas las piezas figuran como sanas.</p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {summary.map((g) => (
                    <li key={g.status} className="flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full border border-slate-300" style={{ background: STATUS_COLORS[g.status] }} />
                      <span className="font-medium">{STATUS_LABELS[g.status]}</span>
                      <span className="text-muted-foreground">({g.teeth.length}):</span>
                      <span>{g.teeth.join(', ')}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border bg-card p-4">
              <div className="mb-2 text-sm font-semibold">Guardar revisión</div>
              {selectedPatient && (
                <p className="mb-2 text-xs text-muted-foreground">
                  Paciente: {selectedPatient.first_name} {selectedPatient.last_name}
                  {doctor ? ` · Firma: ${doctor.full_name}` : ''}
                </p>
              )}
              <textarea
                className={`${fieldCls} w-full`}
                rows={2}
                placeholder="Nota de la revisión (opcional)"
                value={note}
                disabled={readOnly}
                onChange={(e) => setNote(e.target.value)}
              />
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">
                  {dirty ? 'Hay cambios sin guardar.' : 'Sin cambios pendientes.'}
                </span>
                <button
                  type="button"
                  disabled={saving || readOnly || !dirty || (!demo && !patientId)}
                  onClick={save}
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? 'Guardando…' : 'Guardar como nueva revisión'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {toast && <Toast message={toast.message} tone={toast.tone} onDone={() => setToast(null)} />}
    </div>
  );
}
