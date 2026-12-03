# Odontograma Compacto

Módulo embeddable para usar dentro de la ficha del paciente.

## Uso básico

```tsx
import { CompactOdontogram } from '@/components/odontogram-compact';

<CompactOdontogram
  data={odontogramData}
  readOnly={false}
  showAiSuggestions
  onChange={(next) => setOdontogramData(next)}
/>
```

## Características

- Reutiliza `Tooth` y `@/lib/odontogram` (no duplica lógica)
- Versión compacta (solo permanentes) para caber en ficha
- Panel de sugerencias IA basado en hallazgos
- Listo para controlar desde el padre (controlled) o uso interno (uncontrolled)

## Qué falta (Claude)

1. Integrar en `patient-record` (pestaña o sección clínica)
2. Añadir estados faltantes: `implante`, `brackets` / frenillos
3. Conectar persistencia real (ya existe `odontogram_revisions`)
4. Mejorar sugerencias IA (opcional: llamar a endpoint Grok/OpenAI)
