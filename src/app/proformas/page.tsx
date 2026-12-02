'use client';
import { matchesQuery } from '@/lib/searchText';
import { docName, getActiveCountry, getCountry, primaryDoc, validateDocument } from '@/lib/countries';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import AppLayout from '@/components/AppLayout';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import EmptyState from '@/components/ui/EmptyState';
import Icon from '@/components/ui/AppIcon';
import Toast from '@/components/ui/Toast';
import { getSupabase } from '@/lib/supabase/client';
import { useAuth } from '@/components/AuthProvider';
import { Field, fld, btnGhost, btnPrimary, money, today } from '@/app/patient-record/components/tabs/formKit';
import { linkApprovedProformaToFinance } from '@/lib/financeLink';

type Line = { piece: string; procedure: string; qty: number; unit_price: number | ''; discount: number | '' };
type Budget = {
  id: string;
  code: string;
  date: string | null;
  status: string | null;
  paid: number | null;
  patient_id: string | null;
  guest_name: string | null;
  guest_phone: string | null;
  budget_lines: { piece: string | null; procedure: string; qty: number | null; unit_price: number | null; discount?: number | null }[];
};
type CatalogProc = { id: string; name: string; price: number | null };

const STATUSES = ['Borrador', 'Enviada', 'Aprobada', 'Parcialmente pagada', 'Pagada'];
const blank = (): Line => ({ piece: '', procedure: '', qty: 1, unit_price: '', discount: '' });
const lineNet = (l: { qty: number | null; unit_price: number | null | ''; discount?: number | null | '' }) => {
  const q = Number(l.qty) || 0;
  const u = Number(l.unit_price) || 0;
  const d = Math.min(100, Math.max(0, Number(l.discount) || 0));
  return q * u * (1 - d / 100);
};
const totalOf = (ls: { qty: number | null; unit_price: number | null | ''; discount?: number | null | '' }[]) =>
  ls.reduce((a, l) => a + lineNet(l), 0);

export default function ProformasPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Budget[] | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<{ id: string | null; code: string } | null>(null);
  const [date, setDate] = useState('');
  const [status, setStatus] = useState('Borrador');
  const [paid, setPaid] = useState('0');
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  // Autocompletado del nombre de referencia: pacientes registrados y referencias anteriores
  type Sugg = { key: string; kind: 'patient' | 'guest'; name: string; doc?: string | null; phone?: string | null; id?: string };
  const [linked, setLinked] = useState<{ id: string; name: string } | null>(null);
  const [suggestions, setSuggestions] = useState<Sugg[]>([]);
  const [showSugg, setShowSugg] = useState(false);
  const [lines, setLines] = useState<Line[]>([blank()]);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const [acceptFor, setAcceptFor] = useState<Budget | null>(null);
  const [reg, setReg] = useState({ first_name: '', last_name: '', cedula: '', phone: '', email: '' });
  const [catalog, setCatalog] = useState<CatalogProc[]>([]);
  const [procQuery, setProcQuery] = useState('');
  const [activeLine, setActiveLine] = useState<number | null>(null);

  const loadCatalog = useCallback(async () => {
    if (!user?.clinicId) return;
    let { data, error: e } = await getSupabase()
      .from('procedures')
      .select('id, name, price')
      .eq('clinic_id', user.clinicId)
      .eq('active', true)
      .order('name');
    if (e) {
      const r = await getSupabase().from('procedures').select('id, name, price').order('name');
      data = r.data;
    }
    setCatalog((data as CatalogProc[]) || []);
  }, [user?.clinicId]);

  const load = useCallback(async () => {
    if (!user?.clinicId) return;
    const sb = getSupabase();
    let { data, error: e } = await sb
      .from('budgets')
      .select('id, code, date, status, paid, patient_id, guest_name, guest_phone, budget_lines(piece, procedure, qty, unit_price, discount)')
      .eq('clinic_id', user.clinicId)
      .is('patient_id', null)
      .order('created_at', { ascending: false });
    if (e && /guest_|discount/i.test(e.message || '')) {
      const retry = await sb
        .from('budgets')
        .select('id, code, date, status, paid, patient_id, budget_lines(piece, procedure, qty, unit_price)')
        .eq('clinic_id', user.clinicId)
        .is('patient_id', null)
        .order('created_at', { ascending: false });
      data = retry.data as typeof data;
      e = retry.error;
    }
    if (e) setError(e.message || 'No se pudieron cargar las proformas.');
    else {
      setError('');
      setRows((data as unknown as Budget[]) || []);
    }
  }, [user?.clinicId]);

  useEffect(() => {
    setRows(null);
    load();
    loadCatalog();
  }, [load, loadCatalog]);

  const total = useMemo(() => totalOf(lines), [lines]);

  const filteredCatalog = useMemo(() => {
    const q = procQuery.trim().toLowerCase();
    if (!q) return catalog.slice(0, 12);
    return catalog.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 12);
  }, [catalog, procQuery]);

  useEffect(() => {
    const clinicId = user?.clinicId;
    const q = guestName.trim().replace(/[,()%*\\]/g, ' ').trim();
    if (!editing || linked || !clinicId || q.length < 2) {
      setSuggestions([]);
      return;
    }
    let alive = true;
    const t = setTimeout(async () => {
      let query = getSupabase().from('patients').select('id, first_name, last_name, cedula, phone').eq('clinic_id', clinicId).eq('active', true).limit(6);
      q.split(/\s+/).slice(0, 3).forEach((tok) => {
        query = query.or(`first_name.ilike.%${tok}%,last_name.ilike.%${tok}%,cedula.ilike.%${tok}%`);
      });
      const { data } = await query;
      if (!alive) return;
      const pats: Sugg[] = ((data as { id: string; first_name: string; last_name: string; cedula: string | null; phone: string | null }[]) || []).map((p) => ({
        key: `p-${p.id}`, kind: 'patient', id: p.id, name: `${p.first_name} ${p.last_name}`.trim(), doc: p.cedula, phone: p.phone,
      }));
      const seen = new Set<string>();
      const guests: Sugg[] = (rows || [])
        .filter((b) => b.guest_name && matchesQuery(q, b.guest_name))
        .filter((b) => { const k = String(b.guest_name).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
        .slice(0, 3)
        .map((b) => ({ key: `g-${b.id}`, kind: 'guest' as const, name: String(b.guest_name), phone: b.guest_phone }));
      setSuggestions([...pats, ...guests]);
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [guestName, linked, editing, user?.clinicId, rows]);

  function pickSuggestion(s: Sugg) {
    setGuestName(s.name);
    if (s.phone && !guestPhone.trim()) setGuestPhone(s.phone);
    setLinked(s.kind === 'patient' && s.id ? { id: s.id, name: s.name } : null);
    setSuggestions([]);
    setShowSugg(false);
  }

  function openNew() {
    setLinked(null);
    setEditing({ id: null, code: `PRF-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}` });
    setDate(today());
    setStatus('Borrador');
    setPaid('0');
    setGuestName('');
    setGuestPhone('');
    setLines([blank()]);
    setProcQuery('');
    setActiveLine(null);
  }

  function openEdit(b: Budget) {
    setLinked(null);
    setEditing({ id: b.id, code: b.code });
    setDate(b.date || today());
    setStatus(b.status || 'Borrador');
    setPaid(String(b.paid ?? 0));
    setGuestName(b.guest_name || '');
    setGuestPhone(b.guest_phone || '');
    setLines(
      b.budget_lines.length
        ? b.budget_lines.map((l) => ({
            piece: l.piece || '',
            procedure: l.procedure,
            qty: l.qty || 1,
            unit_price: l.unit_price == null || Number(l.unit_price) === 0 ? '' : Number(l.unit_price),
            discount: l.discount == null || Number(l.discount) === 0 ? '' : Number(l.discount),
          }))
        : [blank()],
    );
  }

  const setLine = (i: number, patch: Partial<Line>) =>
    setLines((ls) =>
      ls.map((l, idx) => {
        if (idx !== i) return l;
        const next = { ...l, ...patch };
        if (patch.unit_price !== undefined) {
          next.unit_price = patch.unit_price === '' ? '' : Number(patch.unit_price) || 0;
        }
        if (patch.discount !== undefined) {
          next.discount =
            patch.discount === '' ? '' : Math.min(100, Math.max(0, Number(patch.discount) || 0));
        }
        return next;
      }),
    );

  function pickProcedure(lineIdx: number, p: CatalogProc) {
    setLine(lineIdx, {
      procedure: p.name,
      unit_price: p.price == null || Number(p.price) === 0 ? '' : Number(p.price),
    });
    setProcQuery('');
    setActiveLine(null);
  }

  async function save() {
    if (!editing || !user?.clinicId) return;
    const valid = lines.filter((l) => l.procedure.trim());
    if (valid.length === 0) return setToast('Agrega al menos un procedimiento.');
    setSaving(true);
    const sb = getSupabase();
    const header: Record<string, unknown> = {
      date: date || today(),
      status,
      paid: Number(paid) || 0,
      // Si se eligió un paciente registrado, la proforma queda vinculada a él (sin nombre de referencia suelto)
      patient_id: linked?.id ?? null,
      clinic_id: user.clinicId,
      code: editing.code,
    };
    header.guest_name = linked ? null : guestName.trim() || null;
    header.guest_phone = linked ? null : guestPhone.trim() || null;

    let budgetId = editing.id;
    let err: string | null = null;
    let oldLineIds: string[] = [];
    // Al editar NO se reenvían patient_id, clinic_id ni code: antes, cada edición ponía patient_id en null
    // y desvinculaba al paciente de una proforma ya aceptada.
    const { patient_id: _pid, clinic_id: _cid, code: _code, ...updateHeader } = header;
    if (linked) updateHeader.patient_id = linked.id;

    if (budgetId) {
      let up = await sb.from('budgets').update(updateHeader).eq('id', budgetId);
      if (up.error && /guest_/i.test(up.error.message || '')) {
        const { guest_name: _g, guest_phone: _p, ...rest } = updateHeader;
        up = await sb.from('budgets').update(rest).eq('id', budgetId);
      }
      err = up.error?.message || null;
      if (!err) {
        const old = await sb.from('budget_lines').select('id').eq('budget_id', budgetId);
        err = old.error?.message || null;
        oldLineIds = (old.data || []).map((r) => String((r as { id: string }).id));
      }
    } else {
      let ins = await sb.from('budgets').insert(header).select('id').maybeSingle();
      if (ins.error && /guest_/i.test(ins.error.message || '')) {
        const { guest_name: _g, guest_phone: _p, ...rest } = header;
        ins = await sb.from('budgets').insert(rest).select('id').maybeSingle();
      }
      err = ins.error?.message || (ins.data ? null : 'sin respuesta');
      budgetId = ins.data ? String((ins.data as { id: string }).id) : null;
    }

    if (!err && budgetId) {
      const payload = valid.map((l) => ({
        clinic_id: user.clinicId,
        budget_id: budgetId,
        piece: l.piece.trim() || null,
        procedure: l.procedure.trim(),
        qty: l.qty,
        unit_price: Number(l.unit_price) || 0,
        discount: Number(l.discount) || 0,
      }));
      let linesIns = await sb.from('budget_lines').insert(payload);
      if (linesIns.error && /discount/i.test(linesIns.error.message || '')) {
        linesIns = await sb.from('budget_lines').insert(
          valid.map((l) => ({
            clinic_id: user.clinicId,
            budget_id: budgetId,
            piece: l.piece.trim() || null,
            procedure: Number(l.discount) > 0 ? `${l.procedure.trim()} (−${l.discount}%)` : l.procedure.trim(),
            qty: l.qty,
            unit_price: Number(((Number(l.unit_price) || 0) * (1 - (Number(l.discount) || 0) / 100)).toFixed(2)),
          })),
        );
      }
      err = linesIns.error?.message || null;
      if (!err && oldLineIds.length) {
        const del = await sb.from('budget_lines').delete().in('id', oldLineIds);
        if (del.error) err = `Se guardaron las líneas nuevas pero no se pudieron quitar las anteriores: ${del.error.message}`;
      }
      if (err && !editing.id) await sb.from('budgets').delete().eq('id', budgetId);
    }
    setSaving(false);
    if (err) return setToast(`No se pudo guardar: ${err}`);
    setEditing(null);
    setToast(`Proforma ${editing.code} guardada.`);
    load();
  }

  async function acceptAndRegister() {
    if (!acceptFor || !user?.clinicId) return;
    if (!reg.first_name.trim() || !reg.last_name.trim()) return setToast('Nombre y apellido son obligatorios.');
    if (!reg.cedula.trim()) return setToast(`Ingresa el documento (${docName()}) para aceptar.`);
    const docCheck = validateDocument(getActiveCountry(), primaryDoc().code, reg.cedula);
    if (!docCheck.ok) return setToast(docCheck.error);
    setSaving(true);
    const sb = getSupabase();
    const { data: patient, error: pe } = await sb
      .from('patients')
      .insert({
        clinic_id: user.clinicId,
        first_name: reg.first_name.trim(),
        last_name: reg.last_name.trim(),
        cedula: docCheck.value,
        id_country: getActiveCountry(),
        id_type: primaryDoc().code,
        phone: reg.phone.trim() || null,
        email: reg.email.trim() || null,
        active: true,
      })
      .select('id')
      .maybeSingle();
    if (pe || !patient) {
      setSaving(false);
      return setToast(`No se pudo registrar el paciente: ${pe?.message || 'error'}`);
    }
    const patientId = (patient as { id: string }).id;
    const guestNameSnap = acceptFor.guest_name;
    const guestPhoneSnap = acceptFor.guest_phone;
    const { error: be } = await sb
      .from('budgets')
      .update({ patient_id: patientId, status: 'Aprobada', guest_name: null, guest_phone: null })
      .eq('id', acceptFor.id);
    setSaving(false);
    if (be) return setToast(`Paciente creado, pero no se vinculó el presupuesto: ${be.message}`);

    const tot = totalOf(acceptFor.budget_lines);
    const concept = acceptFor.budget_lines.map((l) => l.procedure).join('; ').slice(0, 180);
    linkApprovedProformaToFinance({
      proformaCode: acceptFor.code,
      patientName: `${reg.first_name.trim()} ${reg.last_name.trim()}`.trim(),
      patientId,
      guestName: guestNameSnap,
      guestPhone: guestPhoneSnap,
      concept: concept || `Proforma ${acceptFor.code}`,
      total: tot,
      paid: Number(acceptFor.paid || 0),
    });

    setAcceptFor(null);
    setToast(`Presupuesto ${acceptFor.code} aceptado, paciente registrado y cargo en finanzas.`);
    load();
  }

  return (
    <AppLayout>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Proformas independientes</h1>
            <p className="text-sm text-muted-foreground">
              Clientes no registrados · código PRF. Al aceptar se crea la ficha y se vincula.
            </p>
          </div>
          <button type="button" className={btnPrimary()} onClick={openNew}>
            <Icon name="PlusIcon" size={16} /> Nueva proforma
          </button>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}
        {!rows && !error && <div className="h-24 animate-pulse rounded-xl bg-muted/40" />}
        {rows && rows.length === 0 && (
          <EmptyState
            icon={<Icon name="DocumentTextIcon" size={24} />}
            title="Sin proformas independientes"
            description="Crea una proforma con código. Cuando el cliente acepte, registras sus datos."
          />
        )}

        <div className="space-y-4">
          {rows?.map((b) => {
            const t = totalOf(b.budget_lines);
            return (
              <article key={b.id} className="rounded-2xl border border-border bg-card shadow-sm">
                <header className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
                  <span className="font-mono text-sm font-semibold text-primary">{b.code}</span>
                  <span className="text-xs text-muted-foreground">{b.date || ''}</span>
                  {b.status && <Badge>{b.status}</Badge>}
                  {(b.guest_name || b.guest_phone) && (
                    <span className="text-xs text-muted-foreground">
                      {b.guest_name || 'Sin nombre'}{b.guest_phone ? ` · ${b.guest_phone}` : ''}
                    </span>
                  )}
                  <div className="ml-auto flex gap-2">
                    {(b.status === 'Borrador' || b.status === 'Enviada') && (
                      <button
                        type="button"
                        className={btnPrimary()}
                        onClick={() => {
                          setAcceptFor(b);
                          setReg({
                            first_name: (b.guest_name || '').split(' ')[0] || '',
                            last_name: (b.guest_name || '').split(' ').slice(1).join(' ') || '',
                            cedula: '',
                            phone: b.guest_phone || '',
                            email: '',
                          });
                        }}
                      >
                        Cliente aceptó · Registrar
                      </button>
                    )}
                    <button type="button" className={btnGhost} onClick={() => openEdit(b)}>
                      <Icon name="PencilSquareIcon" size={14} /> Editar
                    </button>
                  </div>
                </header>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs uppercase text-muted-foreground">
                        <th className="px-4 py-2">Pieza</th>
                        <th className="px-4 py-2">Procedimiento</th>
                        <th className="px-4 py-2">Cant.</th>
                        <th className="px-4 py-2">P. unit.</th>
                        <th className="px-4 py-2">Desc. %</th>
                        <th className="px-4 py-2">Neto</th>
                      </tr>
                    </thead>
                    <tbody>
                      {b.budget_lines.map((l, i) => (
                        <tr key={i} className="border-t border-border">
                          <td className="px-4 py-2">{l.piece || '—'}</td>
                          <td className="px-4 py-2">{l.procedure}</td>
                          <td className="px-4 py-2">{l.qty ?? 1}</td>
                          <td className="px-4 py-2">{money(Number(l.unit_price || 0))}</td>
                          <td className="px-4 py-2">{Number(l.discount) ? `${Number(l.discount)} %` : '—'}</td>
                          <td className="px-4 py-2 font-semibold">{money(lineNet(l))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <footer className="flex justify-end gap-4 border-t border-border px-4 py-3 text-sm">
                  <span>Total <strong>{money(t)}</strong></span>
                </footer>
              </article>
            );
          })}
        </div>

        <Modal
          open={!!editing}
          onClose={() => !saving && setEditing(null)}
          size="xl"
          title={editing?.id ? `Editar ${editing.code}` : 'Nueva proforma independiente'}
          subtitle={editing ? `Código ${editing.code} · sin ficha de paciente` : undefined}
          footer={
            <>
              <span className="mr-auto text-base font-semibold">Total {money(total)}</span>
              <button type="button" className={btnGhost} onClick={() => setEditing(null)} disabled={saving}>Cancelar</button>
              <button type="button" className={btnPrimary(saving)} onClick={save} disabled={saving}>{saving ? 'Guardando…' : 'Guardar proforma'}</button>
            </>
          }
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Fecha"><input type="date" className={fld} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
            <Field label="Estado">
              <select className={fld} value={status} onChange={(e) => setStatus(e.target.value)}>
                {STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
            <Field label={`Abonado (${getCountry(user?.clinicCountry).currency})`}><input type="number" min="0" step="0.01" className={fld} value={paid} onChange={(e) => setPaid(e.target.value)} /></Field>
            <Field label="Nombre de referencia (opcional)" className="sm:col-span-2">
              <div className="relative">
                <input
                  className={fld}
                  value={guestName}
                  autoComplete="off"
                  onChange={(e) => { setGuestName(e.target.value); setLinked(null); setShowSugg(true); }}
                  onFocus={() => setShowSugg(true)}
                  onBlur={() => setTimeout(() => setShowSugg(false), 150)}
                  placeholder="Escribe un nombre o documento para buscar pacientes…"
                />
                {showSugg && suggestions.length > 0 && (
                  <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-border bg-card py-1 shadow-lg">
                    {suggestions.map((s) => (
                      <li key={s.key}>
                        <button
                          type="button"
                          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
                          onMouseDown={(e) => { e.preventDefault(); pickSuggestion(s); }}
                        >
                          <span className="font-medium">{s.name}</span>
                          <span className="text-xs text-muted-foreground">
                            {s.kind === 'patient' ? `Paciente · ${s.doc || 'sin documento'}` : 'Referencia anterior'}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {linked && (
                <p className="mt-1 text-xs text-primary">
                  Vinculada al paciente registrado: {linked.name}{' '}
                  <button type="button" className="underline" onClick={() => setLinked(null)}>quitar</button>
                </p>
              )}
            </Field>
            <Field label="Teléfono (opcional)">
              <input className={fld} value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} />
            </Field>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold">Procedimientos</p>
            {catalog.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Catálogo vacío — configura precios en{' '}
                <a href="/clinic-settings" className="font-semibold text-primary underline-offset-2 hover:underline">Configuración</a>
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">{catalog.length} procedimientos en catálogo</p>
            )}
          </div>

          <div className="mt-2 space-y-3">
            {lines.map((l, i) => (
              <div key={i} className="rounded-xl border border-border bg-muted/20 p-3">
                <div className="grid grid-cols-12 items-end gap-2">
                  <Field label="Pieza" className="col-span-2 sm:col-span-1">
                    <input className={fld} value={l.piece} onChange={(e) => setLine(i, { piece: e.target.value })} placeholder="36" />
                  </Field>
                  <Field label="Procedimiento *" className="col-span-10 sm:col-span-5 relative">
                    <input
                      className={fld}
                      value={l.procedure}
                      onFocus={() => setActiveLine(i)}
                      onChange={(e) => {
                        setLine(i, { procedure: e.target.value });
                        setProcQuery(e.target.value);
                        setActiveLine(i);
                      }}
                      placeholder="Buscar o escribir procedimiento…"
                    />
                    {activeLine === i && filteredCatalog.length > 0 && (
                      <ul className="absolute z-30 mt-1 max-h-48 w-full overflow-auto rounded-lg border border-border bg-card shadow-lg">
                        {filteredCatalog.map((p) => (
                          <li key={p.id}>
                            <button
                              type="button"
                              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => pickProcedure(i, p)}
                            >
                              <span>{p.name}</span>
                              <span className="tabular text-xs font-semibold text-muted-foreground">
                                {p.price != null ? money(Number(p.price)) : '—'}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </Field>
                  <Field label="Cant." className="col-span-3 sm:col-span-1">
                    <input type="number" min="1" className={fld} value={l.qty} onChange={(e) => setLine(i, { qty: Number(e.target.value) })} />
                  </Field>
                  <Field label="P. unitario" className="col-span-4 sm:col-span-2">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={fld}
                      value={l.unit_price}
                      onChange={(e) => setLine(i, { unit_price: e.target.value === '' ? '' : Number(e.target.value) })}
                      placeholder="0.00"
                    />
                  </Field>
                  <Field label="Desc. %" className="col-span-3 sm:col-span-1">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      className={fld}
                      value={l.discount}
                      onChange={(e) => setLine(i, { discount: e.target.value === '' ? '' : Number(e.target.value) })}
                      placeholder="0"
                    />
                  </Field>
                  <div className="col-span-6 sm:col-span-1 mb-2 text-right text-sm font-semibold tabular-nums">{money(lineNet(l))}</div>
                  <button
                    type="button"
                    className="col-span-6 sm:col-span-1 mb-1 rounded-md p-2 text-muted-foreground hover:bg-muted"
                    onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((_, k) => k !== i) : ls))}
                    aria-label="Quitar línea"
                  >
                    <Icon name="TrashIcon" size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <button type="button" className={`${btnGhost} mt-3`} onClick={() => setLines((ls) => [...ls, blank()])}>
            <Icon name="PlusIcon" size={14} /> Agregar procedimiento
          </button>
        </Modal>

        <Modal
          open={!!acceptFor}
          onClose={() => !saving && setAcceptFor(null)}
          size="lg"
          title={`Registrar paciente · ${acceptFor?.code || ''}`}
          subtitle="El cliente aceptó el presupuesto. Completa los datos para crear la ficha."
          footer={
            <>
              <button type="button" className={btnGhost} onClick={() => setAcceptFor(null)} disabled={saving}>Cancelar</button>
              <button type="button" className={btnPrimary(saving)} onClick={acceptAndRegister} disabled={saving}>
                {saving ? 'Registrando…' : 'Registrar y vincular'}
              </button>
            </>
          }
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nombre *"><input className={fld} value={reg.first_name} onChange={(e) => setReg({ ...reg, first_name: e.target.value })} /></Field>
            <Field label="Apellido *"><input className={fld} value={reg.last_name} onChange={(e) => setReg({ ...reg, last_name: e.target.value })} /></Field>
            <Field label={`${docName()} *`}><input className={fld} value={reg.cedula} onChange={(e) => setReg({ ...reg, cedula: e.target.value })} /></Field>
            <Field label="Teléfono"><input className={fld} value={reg.phone} onChange={(e) => setReg({ ...reg, phone: e.target.value })} /></Field>
            <Field label="Email" className="sm:col-span-2"><input className={fld} value={reg.email} onChange={(e) => setReg({ ...reg, email: e.target.value })} /></Field>
          </div>
        </Modal>

        {toast ? <Toast message={toast} onDone={() => setToast('')} /> : null}
      </div>
    </AppLayout>
  );
}
