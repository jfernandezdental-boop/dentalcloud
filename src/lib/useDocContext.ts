'use client';
import { useEffect, useState } from 'react';
import { getSupabase } from '@/lib/supabase/client';
import { useAuth } from '@/components/AuthProvider';
import type { DocClinic, DocPatient } from '@/lib/clinicDocs';
import { getCountry } from '@/lib/countries';

/**
 * Datos reales de la clínica y del paciente para los documentos imprimibles.
 * Se cargan al abrir la pestaña para que "Imprimir" sea instantáneo.
 */
export function useDocContext(patientId: string): { clinic: DocClinic; patient: DocPatient } | null {
  const { user } = useAuth();
  const clinicId = user?.clinicId || null;
  const clinicName = user?.clinicName || 'Clínica dental';
  const [ctx, setCtx] = useState<{ clinic: DocClinic; patient: DocPatient } | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const sb = getSupabase();
      const [c, p] = await Promise.all([
        clinicId
          ? sb
              .from('clinics')
              .select('name, ruc, msp_code, city, address, phone, mobile, email')
              .eq('id', clinicId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        sb
          .from('patients')
          .select('first_name, last_name, cedula, id_country, id_type, birth_date, sex, allergies, history_number')
          .eq('id', patientId)
          .maybeSingle(),
      ]);
      if (!alive) return;
      const cd = c.data as {
        name: string;
        ruc: string | null;
        msp_code: string | null;
        city: string | null;
        address?: string | null;
        phone?: string | null;
        mobile?: string | null;
        email?: string | null;
      } | null;
      const pd = p.data as {
        first_name: string;
        last_name: string;
        cedula: string | null;
        birth_date: string | null;
        sex: string | null;
        allergies: string | null;
        id_country?: string | null;
        id_type?: string | null;
        history_number?: string | null;
      } | null;

      // N.º de historia clínica real; si el paciente no lo tiene, queda en blanco (antes se inventaba uno con dígitos del id).
      const hc = pd?.history_number ? String(pd.history_number) : null;
      const idDocs = getCountry(pd?.id_country).docs;
      const docLabel = idDocs.find((d) => d.code === pd?.id_type)?.label;

      setCtx({
        clinic: {
          name: cd?.name || clinicName,
          ruc: cd?.ruc,
          mspCode: cd?.msp_code,
          city: cd?.city,
          address: cd?.address ?? null,
          phone: cd?.phone ?? null,
          mobile: cd?.mobile ?? null,
          email: cd?.email ?? null,
        },
        patient: {
          name: pd ? `${pd.first_name} ${pd.last_name}`.trim() : 'Paciente',
          cedula: pd?.cedula,
          docLabel,
          hc,
          birthDate: pd?.birth_date,
          sex: pd?.sex,
          allergies: pd?.allergies,
        },
      });
    })();
    return () => {
      alive = false;
    };
  }, [patientId, clinicId, clinicName]);

  return ctx;
}
