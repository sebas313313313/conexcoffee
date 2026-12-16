import { MANEJOS_LOTE } from '@/lib/constants';

export default function ManejoLoteFields({ value, onChange }) {
  return (
    <label className="block font-semibold text-surface-700">
      Manejo agronómico *
      <select required value={value ?? ''} onChange={(event) => onChange(event.target.value)}
        className="mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 font-normal">
        <option value="">Selecciona una opción</option>
        {Object.entries(MANEJOS_LOTE).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </label>
  );
}
