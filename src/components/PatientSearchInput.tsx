'use client';
import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { docName } from '@/lib/countries';
import { getSupabase } from '@/lib/supabase/client';
import { MIN_SEARCH_CHARS, searchPatients, type PatientHit } from '@/lib/searchPatients';
import { inputClass } from '@/components/ui/FormField';

export const SEARCH_DEBOUNCE_MS = 280;

type Props = {
  /** Texto visible en el casillero (lo controla el formulario). */
  value: string;
  /** El usuario escribió a mano: el formulario debe desvincular el paciente. */
  onTextChange: (text: string) => void;
  /** El usuario eligió un paciente de la lista. */
  onSelect: (patient: PatientHit) => void;
  /** Id del paciente vinculado (si lo hay), solo para mostrar el estado. */
  selectedId?: string | null;
  id?: string;
  placeholder?: string;
  disabled?: boolean;
  hasError?: boolean;
  /** Si es true, sin coincidencias se avisa que se puede continuar como visitante. */
  allowGuest?: boolean;
  autoFocus?: boolean;
};

const sexLetter = (s: string | null) => (s ? s.trim().charAt(0).toUpperCase() : '');

function detailLine(p: PatientHit): string {
  const parts: string[] = [];
  if (p.cedula) parts.push(`${docName()} ${p.cedula}`);
  if (p.history_number) parts.push(`HC ${p.history_number}`);
  const agesex = [p.age != null ? `${p.age} años` : '', sexLetter(p.sex)].filter(Boolean).join(' · ');
  if (agesex) parts.push(agesex);
  return parts.join('  ·  ');
}

/**
 * Casillero reutilizable para buscar pacientes de la clínica.
 * - Busca desde 2 caracteres, con espera de ~280 ms al escribir (debounce).
 * - Lista con nombre, documento, HC, edad y sexo.
 * - Teclado: ↑ ↓ para moverse, Enter para elegir, Esc para cerrar.
 * - Si editas el texto a mano, avisa con onTextChange para que se desvincule el paciente.
 */
export default function PatientSearchInput({
  value,
  onTextChange,
  onSelect,
  selectedId = null,
  id,
  placeholder,
  disabled,
  hasError,
  allowGuest = false,
  autoFocus,
}: Props) {
  const autoId = useId();
  const inputId = id || `psi-${autoId}`;
  const listId = `${inputId}-list`;
  const [results, setResults] = useState<PatientHit[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [searched, setSearched] = useState(false);
  const reqRef = useRef(0);
  const skipRef = useRef(false);
  const boxRef = useRef<HTMLDivElement>(null);

  const text = value.trim();

  // Búsqueda con debounce. Tras elegir un paciente no se vuelve a buscar.
  useEffect(() => {
    if (skipRef.current) {
      skipRef.current = false;
      return;
    }
    if (text.length < MIN_SEARCH_CHARS) {
      reqRef.current += 1;
      setResults([]);
      setSearched(false);
      setLoading(false);
      setFailed(false);
      return;
    }
    const mine = ++reqRef.current;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const rows = await searchPatients(getSupabase(), text, 8);
        if (mine !== reqRef.current) return;
        setResults(rows);
        setActive(rows.length ? 0 : -1);
        setFailed(false);
      } catch {
        if (mine !== reqRef.current) return;
        setResults([]);
        setFailed(true);
      } finally {
        if (mine === reqRef.current) {
          setSearched(true);
          setLoading(false);
        }
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [text]);

  // Cierra la lista al hacer clic fuera.
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const choose = useCallback(
    (p: PatientHit) => {
      skipRef.current = true;
      reqRef.current += 1;
      setResults([]);
      setOpen(false);
      setActive(-1);
      setLoading(false);
      onSelect(p);
    },
    [onSelect],
  );

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) setOpen(true);
      if (results.length) setActive((a) => (a + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (results.length) setActive((a) => (a <= 0 ? results.length - 1 : a - 1));
    } else if (e.key === 'Enter') {
      if (open && active >= 0 && results[active]) {
        e.preventDefault();
        choose(results[active]);
      }
    } else if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        e.stopPropagation();
        // El modal escucha Escape en document: sin esto cerraría el formulario entero.
        e.nativeEvent.stopImmediatePropagation();
        setOpen(false);
      }
    }
  };

  const showPanel = open && text.length >= MIN_SEARCH_CHARS && (loading || searched);
  const linked = Boolean(selectedId);

  return (
    <div ref={boxRef} className="relative">
      <div className="relative">
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-activedescendant={showPanel && active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          autoFocus={autoFocus}
          disabled={disabled}
          className={inputClass(!!hasError, linked ? 'pr-24' : '')}
          placeholder={placeholder || `Escribe nombre, ${docName().toLowerCase()} o HC (mín. ${MIN_SEARCH_CHARS} letras)…`}
          value={value}
          onChange={(e) => {
            onTextChange(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
        {linked && (
          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-semibold text-success">
            ✓ Paciente
          </span>
        )}
      </div>

      {showPanel && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-30 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-input bg-card shadow-lg"
        >
          {loading && results.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">Buscando…</li>}
          {!loading && failed && (
            <li className="px-3 py-2 text-sm text-destructive">No se pudo buscar. Intenta de nuevo.</li>
          )}
          {!loading && !failed && searched && results.length === 0 && (
            <li className="px-3 py-2 text-sm text-muted-foreground">
              Ningún paciente coincide{allowGuest ? '. Puedes continuar como visitante.' : '.'}
            </li>
          )}
          {results.map((p, i) => (
            <li
              key={p.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(p);
              }}
              className={`cursor-pointer px-3 py-2 ${i === active ? 'bg-muted' : ''}`}
            >
              <p className="text-sm font-semibold">{p.full_name}</p>
              {detailLine(p) && <p className="text-xs text-muted-foreground">{detailLine(p)}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
