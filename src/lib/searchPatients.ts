/**
 * Búsqueda de pacientes para cualquier casillero con autocompletado.
 * Llama a la función SQL public.search_patients (ya aplicada en Supabase).
 *
 * Busca en: cédula/RUT/DNI, número de historia clínica, teléfono, primer y segundo
 * nombre y ambos apellidos. Ignora tildes, mayúsculas y el orden de las palabras
 * ("gar ana" encuentra "Ana García"). Exige al menos 2 caracteres.
 * Respeta RLS: solo devuelve pacientes de la clínica del usuario.
 *
 * Uso (con debounce desde el input, ver PatientSearchInput):
 *   const results = await searchPatients(getSupabase(), "gar ana");
 */
export type PatientHit = {
  id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  cedula: string | null;
  phone: string | null;
  history_number: string | null;
  birth_date: string | null;
  sex: string | null;
  age: number | null;
};

type RpcClient = {
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

export const MIN_SEARCH_CHARS = 2;

export async function searchPatients(client: RpcClient, query: string, limit = 10): Promise<PatientHit[]> {
  const q = query.trim();
  if (q.length < MIN_SEARCH_CHARS) return [];
  const { data, error } = await client.rpc('search_patients', { q, lim: limit });
  if (error) throw new Error(`search_patients: ${error.message}`);
  return (data as PatientHit[]) ?? [];
}
