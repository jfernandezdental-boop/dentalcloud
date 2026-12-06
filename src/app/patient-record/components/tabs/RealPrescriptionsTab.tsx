'use client';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { getSupabase } from '@/lib/supabase/client';
import { useAuth } from '@/components/AuthProvider';
import Toast from '@/components/ui/Toast';
import Modal from '@/components/ui/Modal';

type Rx = {
  id: string;
  prescription_code: string | null;
  prescription_date: string | null;
  drug: string;
  dose: string | null;
  duration: string | null;
  indications: string | null;
  diagnosis: string | null;
  created_at: string;
};

type Med = { id: string; name: string; dose: string; duration: string; indications: string; category: string };
type RxItem = { id: string; dbId?: string; drug: string; dose: string; duration: string; quantity: string; indications: string };

/** Grupo de medicamentos emitidos juntos (una receta completa). */
type RxGroup = {
  key: string;
  code: string;
  date: string;
  diagnosis: string | null;
  recommendations: string | null;
  items: Rx[];
};

const CATALOG: Med[] = [
  { id: 'm1', name: 'Ibuprofeno 400 mg', dose: '1 comprimido cada 8 horas', duration: '3-5 días', indications: 'Con alimentos. Suspender si molestias gástricas.', category: 'Analgésico / AINE' },
  { id: 'm2', name: 'Paracetamol 500 mg', dose: '1-2 comprimidos cada 6-8 horas', duration: '3-5 días', indications: 'No superar 4 g/día.', category: 'Analgésico / AINE' },
  { id: 'm3', name: 'Diclofenaco 50 mg', dose: '1 comprimido cada 8-12 horas', duration: '3-5 días', indications: 'Con alimentos.', category: 'Antiinflamatorio' },
  { id: 'm4', name: 'Ketorolaco 10 mg', dose: '1 comprimido cada 6-8 horas', duration: 'Máx. 5 días', indications: 'Solo bajo indicación. No prolongar.', category: 'Analgésico / AINE' },
  { id: 'm5', name: 'Amoxicilina 500 mg', dose: '1 cápsula cada 8 horas', duration: '7 días', indications: 'Completar el esquema aunque mejore.', category: 'Antibiótico' },
  { id: 'm6', name: 'Amoxicilina + Ácido clavulánico 875/125', dose: '1 comprimido cada 12 horas', duration: '7 días', indications: 'Con alimentos.', category: 'Antibiótico' },
  { id: 'm7', name: 'Azitromicina 500 mg', dose: '1 comprimido al día', duration: '3 días', indications: 'Tomar a la misma hora.', category: 'Antibiótico' },
  { id: 'm8', name: 'Clindamicina 300 mg', dose: '1 cápsula cada 6-8 horas', duration: '7 días', indications: 'Suspender si diarrea intensa.', category: 'Antibiótico' },
  { id: 'm9', name: 'Metronidazol 500 mg', dose: '1 comprimido cada 8 horas', duration: '7 días', indications: 'No consumir alcohol durante el tratamiento.', category: 'Antibiótico' },
  { id: 'm10', name: 'Clorhexidina 0,12 % enjuague', dose: '15 ml, 2 veces al día', duration: '7-14 días', indications: 'No enjuagar con agua después. Evitar alimentos 30 min.', category: 'Antiséptico' },
  { id: 'm11', name: 'Nimesulida 100 mg', dose: '1 comprimido cada 12 horas', duration: '3-5 días', indications: 'Con alimentos.', category: 'Antiinflamatorio' },
  { id: 'm12', name: 'Dexketoprofeno 25 mg', dose: '1 comprimido cada 8 horas', duration: '3-5 días', indications: 'Con alimentos.', category: 'Analgésico / AINE' },
  { id: 'm13', name: 'Tramadol 50 mg', dose: '1 cápsula cada 8-12 horas', duration: 'Según dolor', indications: 'Puede causar somnolencia. No conducir.', category: 'Analgésico / AINE' },
  { id: 'm14', name: 'Dexametasona 4 mg', dose: 'Según indicación', duration: 'Corto plazo', indications: 'No suspender de golpe si uso prolongado.', category: 'Antiinflamatorio' },
  { id: 'm15', name: 'Omeprazol 20 mg', dose: '1 cápsula en ayunas', duration: 'Mientras use AINE', indications: 'Protector gástrico.', category: 'Anestésico / Otros' },
  { id: 'm16', name: 'Ácido tranexámico 500 mg', dose: 'Según indicación', duration: '1-3 días', indications: 'Control de sangrado postoperatorio.', category: 'Anestésico / Otros' },
  { id: 'm17', name: 'Fluoruro de sodio 0,05 % enjuague', dose: '10 ml, enjuagar 1 minuto cada noche', duration: '30 días', indications: 'No ingerir. Ideal después del cepillado nocturno.', category: 'Anestésico / Otros' },
];

const DEFAULT_RECS = 'Dieta blanda, evitar masticar del lado tratado...';

/** Indicación propia del medicamento, sin la recomendación general que se guarda al final de la fila. */
function ownNote(it: Rx, recommendations: string | null): string {
  const parts = String(it.indications || '').split(' | ');
  return recommendations && parts.length >= 2 && parts[parts.length - 1] === recommendations
    ? parts.slice(0, -1).join(' | ')
    : String(it.indications || '');
}

const CATEGORIES = ['Todos', 'Analgésico / AINE', 'Antiinflamatorio', 'Antibiótico', 'Antiséptico', 'Anestésico / Otros'];

/** Agrupa filas de prescriptions emitidas juntas (misma fecha y ±2 min de created_at). */
function groupRows(list: Rx[]): RxGroup[] {
  const groups: RxGroup[] = [];
  const sorted = [...list].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  for (const row of sorted) {
    const last = groups[groups.length - 1];
    const t = new Date(row.created_at).getTime();
    const same =
      last &&
      last.code === (row.prescription_code || last.code) &&
      last.date === (row.prescription_date || last.date) &&
      Math.abs(new Date(last.items[0].created_at).getTime() - t) < 2 * 60 * 1000;
    if (same && last) {
      last.items.push(row);
    } else {
      const parts = String(row.indications || '').split(' | ');
      const recommendations = parts.length >= 2 ? parts[parts.length - 1] : null;
      groups.push({
        key: row.id,
        code: row.prescription_code || '—',
        date: row.prescription_date || row.created_at?.slice(0, 10) || '—',
        diagnosis: row.diagnosis,
        recommendations,
        items: [row],
      });
    }
  }
  return groups;
}

export default function RealPrescriptionsTab({ patientId }: { patientId: string }) {
  const { user } = useAuth();
  const clinicId = user?.clinicId || null;
  const [rows, setRows] = useState<Rx[] | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<RxGroup | null>(null);
  const [cat, setCat] = useState('Todos');
  const [q, setQ] = useState('');
  const [items, setItems] = useState<RxItem[]>([]);
  const [recs, setRecs] = useState(DEFAULT_RECS);
  const [dx, setDx] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  const load = useCallback(async () => {
    if (!patientId) return;
    setError('');
    const sb = getSupabase();
    const { data, error: e } = await sb
      .from('prescriptions')
      .select('id, prescription_code, prescription_date, drug, dose, duration, indications, diagnosis, created_at')
      .eq('patient_id', patientId)
      .order('created_at', { ascending: false })
      .limit(200);
    if (e) {
      setError(e.message);
      setRows([]);
      return;
    }
    setRows((data as Rx[]) || []);
  }, [patientId]);

  useEffect(() => {
    void load();
  }, [load]);

  const groups = useMemo(() => groupRows(rows || []), [rows]);
  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return CATALOG.filter((m) => (cat === 'Todos' || m.category === cat) && (!qq || m.name.toLowerCase().includes(qq)));
  }, [cat, q]);

  function addMed(m: Med) {
    setItems((prev) => [
      ...prev,
      {
        id: `it-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        drug: m.name,
        dose: m.dose,
        duration: m.duration,
        quantity: '1',
        indications: m.indications,
      },
    ]);
  }

  function removeItem(id: string) {
    setItems((prev) => prev.filter((x) => x.id !== id));
  }

  async function emit() {
    if (!clinicId || !patientId || items.length === 0) return;
    setSaving(true);
    const sb = getSupabase();
    const code = `RX-${Date.now().toString(36).toUpperCase()}`;
    const today = new Date().toISOString().slice(0, 10);
    const diagnosis = dx.trim() || null;
    const payload = items.map((it) => ({
      clinic_id: clinicId,
      patient_id: patientId,
      prescription_code: code,
      prescription_date: today,
      drug: it.drug,
      dose: it.dose || null,
      duration: it.duration || null,
      indications: [it.indications, recs].filter(Boolean).join(' | ') || null,
      diagnosis,
    }));
    const { error: e } = await sb.from('prescriptions').insert(payload);
    setSaving(false);
    if (e) {
      setToast(`No se pudo guardar: ${e.message}`);
      return;
    }
    setToast('Receta emitida');
    setOpen(false);
    setItems([]);
    setRecs(DEFAULT_RECS);
    setDx('');
    setQ('');
    setCat('Todos');
    setEditing(null);
    load();
  }

  function openNew() {
    setEditing(null);
    setItems([]);
    setRecs(DEFAULT_RECS);
    setDx('');
    setQ('');
    setCat('Todos');
    setOpen(true);
  }

  function openEdit(g: RxGroup) {
    setEditing(g);
    setItems(
      g.items.map((x) => ({
        id: `it-${x.id}`,
        dbId: x.id,
        drug: x.drug,
        dose: x.dose || '',
        duration: x.duration || '',
        quantity: '',
        indications: ownNote(x, g.recommendations),
      })),
    );
    setRecs(g.recommendations || '');
    setDx(g.diagnosis || '');
    setQ('');
    setCat('Todos');
    setOpen(true);
  }

  async function saveEdit(g: RxGroup) {
    if (!clinicId || !patientId) return;
    setSaving(true);
    const sb = getSupabase();
    const diagnosis = dx.trim() || null;
    const keptIds = new Set(items.filter((i) => i.dbId).map((i) => i.dbId as string));
    const removedIds = g.items.map((x) => x.id).filter((id) => !keptIds.has(id));

    for (const it of items) {
      const base = {
        drug: it.drug,
        dose: it.dose || null,
        duration: it.duration || null,
        indications: [it.indications, recs].filter(Boolean).join(' | ') || null,
      };
      if (it.dbId) {
        let { error: e } = await sb.from('prescriptions').update({ ...base, diagnosis }).eq('id', it.dbId as string);
        if (e) {
          e = (await sb.from('prescriptions').update(base).eq('id', it.dbId as string)).error;
        }
        if (e) {
          setSaving(false);
          setToast(`No se pudo actualizar: ${e.message}`);
          return;
        }
      } else {
        const { error: e } = await sb.from('prescriptions').insert({
          clinic_id: clinicId,
          patient_id: patientId,
          prescription_code: g.code,
          prescription_date: g.date,
          ...base,
          diagnosis,
        });
        if (e) {
          setSaving(false);
          setToast(`No se pudo agregar ítem: ${e.message}`);
          return;
        }
      }
    }
    if (removedIds.length) {
      const del = await sb.from('prescriptions').delete().in('id', removedIds);
      if (del.error) {
        setSaving(false);
        setToast(`No se pudieron eliminar ítems: ${del.error.message}`);
        return;
      }
    }
    setSaving(false);
    setToast('Receta actualizada');
    setOpen(false);
    setEditing(null);
    setItems([]);
    setRecs(DEFAULT_RECS);
    setDx('');
    load();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold">Recetas</h3>
          <p className="text-sm text-muted-foreground">Emite y edita prescripciones del paciente.</p>
        </div>
        <button type="button" onClick={openNew} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
          Nueva receta
        </button>
      </div>

      {error && <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}

      {!rows ? (
        <div className="text-sm text-muted-foreground">Cargando…</div>
      ) : groups.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Aún no hay recetas para este paciente.</div>
      ) : (
        <div className="space-y-3">
          {groups.map((g) => (
            <div key={g.key} className="rounded-xl border bg-card p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm">
                  <span className="font-semibold">{g.code}</span>
                  <span className="mx-2 text-muted-foreground">·</span>
                  <span className="text-muted-foreground">{g.date}</span>
                  {g.diagnosis ? <span className="ml-2 text-xs text-muted-foreground">Dx: {g.diagnosis}</span> : null}
                </div>
                <button type="button" onClick={() => openEdit(g)} className="rounded-md border px-3 py-1 text-xs font-semibold hover:bg-muted" title="Editar esta receta">
                  Editar
                </button>
              </div>
              <ul className="space-y-1 text-sm">
                {g.items.map((it) => (
                  <li key={it.id}>
                    <span className="font-medium">{it.drug}</span>
                    {it.dose ? <span className="text-muted-foreground"> — {it.dose}</span> : null}
                    {it.duration ? <span className="text-muted-foreground"> · {it.duration}</span> : null}
                  </li>
                ))}
              </ul>
              {g.recommendations ? <p className="mt-2 text-xs text-muted-foreground">Recs: {g.recommendations}</p> : null}
            </div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? `Editar receta ${editing.code}` : 'Nueva receta'}>
        <div className="space-y-4">
          <div className="grid gap-2 md:grid-cols-2">
            <input className="rounded-lg border px-3 py-2 text-sm" placeholder="Diagnóstico (opcional)" value={dx} onChange={(e) => setDx(e.target.value)} />
            <input className="rounded-lg border px-3 py-2 text-sm" placeholder="Recomendaciones generales" value={recs} onChange={(e) => setRecs(e.target.value)} />
          </div>
          <div className="flex flex-wrap gap-2">
            <input className="min-w-[160px] flex-1 rounded-lg border px-3 py-2 text-sm" placeholder="Buscar medicamento…" value={q} onChange={(e) => setQ(e.target.value)} />
            <select className="rounded-lg border px-3 py-2 text-sm" value={cat} onChange={(e) => setCat(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="max-h-40 overflow-auto rounded-lg border">
            {filtered.map((m) => (
              <button key={m.id} type="button" onClick={() => addMed(m)} className="flex w-full items-center justify-between border-b px-3 py-2 text-left text-sm hover:bg-muted last:border-0">
                <span>{m.name}</span>
                <span className="text-xs text-muted-foreground">{m.category}</span>
              </button>
            ))}
          </div>
          <div className="space-y-2">
            <div className="text-sm font-semibold">Ítems de la receta</div>
            {items.length === 0 ? (
              <p className="text-sm text-muted-foreground">Agrega medicamentos del catálogo.</p>
            ) : (
              items.map((it) => (
                <div key={it.id} className="flex flex-wrap items-start gap-2 rounded-lg border p-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{it.drug}</div>
                    <div className="text-xs text-muted-foreground">{it.dose} · {it.duration}</div>
                  </div>
                  <button type="button" className="text-xs text-rose-600" onClick={() => removeItem(it.id)}>Quitar</button>
                </div>
              ))
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="rounded-lg border px-4 py-2 text-sm" onClick={() => setOpen(false)}>Cancelar</button>
            <button
              type="button"
              disabled={saving || items.length === 0}
              onClick={() => (editing ? saveEdit(editing) : emit())}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              {saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Emitir receta'}
            </button>
          </div>
        </div>
      </Modal>
      {toast ? <Toast message={toast} onDone={() => setToast('')} /> : null}
    </div>
  );
}
