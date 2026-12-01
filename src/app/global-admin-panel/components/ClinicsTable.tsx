'use client';
import React, { useCallback, useEffect, useState } from 'react';
import Icon from '@/components/ui/AppIcon';
import Badge from '@/components/ui/Badge';
import Toast from '@/components/ui/Toast';
import EmptyState from '@/components/ui/EmptyState';
import CreateClinicModal from './CreateClinicModal';
import EditClinicModal from './EditClinicModal';
import {
  listClinics,
  setClinicActive,
  resetClinicAdminPassword,
  type ClinicRecord,
} from '@/lib/supabase/clinicsAdmin';
import { hasSupabaseEnv } from '@/lib/supabase/client';

function isDemoClinic(name: string) {
  return /sonrisa\s*boreal/i.test(name);
}

function statusTone(status: string): 'success' | 'warning' | 'danger' | 'neutral' {
  const s = status.toLowerCase();
  if (s.includes('susp') || s.includes('inactiv') || s.includes('vencid')) return 'danger';
  if (s.includes('prueba') || s.includes('pend')) return 'warning';
  if (s.includes('activ')) return 'success';
  return 'neutral';
}

export default function ClinicsTable() {
  const [rows, setRows] = useState<ClinicRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editClinic, setEditClinic] = useState<ClinicRecord | null>(null);
  const [toast, setToast] = useState('');
  const [q, setQ] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    if (!hasSupabaseEnv()) {
      setError('Configura NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY');
      setRows([]);
      setLoading(false);
      return;
    }
    const { rows: list, error: err } = await listClinics();
    if (err) setError(err);
    setRows(list);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = rows.filter(
    (r) =>
      !q ||
      r.name.toLowerCase().includes(q.toLowerCase()) ||
      r.city.toLowerCase().includes(q.toLowerCase()),
  );

  const toggleActive = async (c: ClinicRecord) => {
    const currentlyActive = /activ/i.test(c.status) && !/inactiv/i.test(c.status);
    const nextActive = !currentlyActive;
    setBusyId(c.id);
    try {
      await setClinicActive(c.table, c.id, nextActive);
      setToast(nextActive ? 'Clínica activada' : 'Clínica desactivada');
      load();
    } catch (e: unknown) {
      setToast(e instanceof Error ? e.message : 'No se pudo cambiar el estado');
    } finally {
      setBusyId(null);
    }
  };

  const resetPassword = async (c: ClinicRecord) => {
    if (!c.adminEmail) {
      setToast('Esta clínica no tiene email de administrador registrado');
      return;
    }
    if (!window.confirm(`Se enviará un correo de restablecimiento de contraseña a ${c.adminEmail}. ¿Continuar?`)) return;
    setBusyId(c.id);
    try {
      await resetClinicAdminPassword(c.adminEmail);
      setToast('Correo de restablecimiento enviado');
    } catch (e: unknown) {
      setToast(e instanceof Error ? e.message : 'No se pudo enviar el correo');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="rounded-2xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5">
        <div>
          <h3 className="text-base font-semibold">Clínicas de la red</h3>
          <p className="text-xs text-muted-foreground">
            {loading ? 'Cargando…' : `${rows.length} clínicas · datos reales`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar clínica o ciudad"
            aria-label="Buscar clínicas"
            className="w-full max-w-xs rounded-lg border border-border bg-background px-3 py-2 text-sm sm:w-56"
          />
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
          >
            <Icon name="PlusIcon" size={16} />
            Nueva clínica
          </button>
        </div>
      </div>
      {loading ? (
        <div className="p-8 text-center text-sm text-muted-foreground">Cargando clínicas...</div>
      ) : error && filtered.length === 0 ? (
        <div className="p-6">
          <EmptyState icon={<Icon name="ExclamationTriangleIcon" size={22} />} title="No se pudieron cargar clínicas" description={error} />
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-6">
          <EmptyState icon={<Icon name="BuildingOffice2Icon" size={22} />} title="Sin clínicas" description="Crea la primera clínica real." />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Nombre</th>
                <th className="px-4 py-3">Ciudad</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Admin</th>
                <th className="px-4 py-3">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id} className="border-t border-border">
                  <td className="px-4 py-3 font-medium">
                    {c.name}
                    {isDemoClinic(c.name) ? (
                      <span className="ml-2 text-[10px] uppercase text-muted-foreground">demo</span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">{c.city}</td>
                  <td className="px-4 py-3">{c.plan}</td>
                  <td className="px-4 py-3">
                    <Badge tone={statusTone(c.status)}>{c.status}</Badge>
                  </td>
                  <td className="px-4 py-3 text-xs">{c.admin}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => setEditClinic(c)}
                        className="rounded-lg border border-input px-2 py-1 text-xs font-semibold hover:bg-muted disabled:opacity-50"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => toggleActive(c)}
                        className="rounded-lg border border-input px-2 py-1 text-xs font-semibold hover:bg-muted disabled:opacity-50"
                      >
                        {/activ/i.test(c.status) && !/inactiv/i.test(c.status) ? 'Suspender' : 'Activar'}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === c.id || !c.adminEmail}
                        onClick={() => resetPassword(c)}
                        className="rounded-lg border border-input px-2 py-1 text-xs font-semibold hover:bg-muted disabled:opacity-50"
                      >
                        Reset pass
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {createOpen ? <CreateClinicModal open={createOpen} onClose={() => setCreateOpen(false)} onDone={() => { setCreateOpen(false); load(); }} /> : null}
      {editClinic ? (
        <EditClinicModal
          clinic={editClinic}
          open={!!editClinic}
          onClose={() => setEditClinic(null)}
          onDone={() => {
            setEditClinic(null);
            load();
          }}
        />
      ) : null}
      {toast ? <Toast message={toast} onDone={() => setToast('')} /> : null}
    </section>
  );
}
