import { useState } from 'react';

export default function VariedadLoteFields({ variedades, variedadId, onChange }) {
  const seleccionada = variedades.find(({ id }) => String(id) === String(variedadId));
  const [especie, setEspecie] = useState(seleccionada?.especie ?? '');
  const especies = [...new Set(variedades.map((variedad) => variedad.especie).filter(Boolean))];
  const disponibles = variedades.filter((variedad) => variedad.especie === especie);
  const selectClass = 'mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 font-normal';

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block font-semibold text-surface-700">
        Especie *
        <select required value={especie} className={selectClass} onChange={(event) => { setEspecie(event.target.value); onChange(''); }}>
          <option value="">Selecciona una especie</option>
          {especies.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </label>
      <label className="block font-semibold text-surface-700">
        Variedad de café *
        <select required value={variedadId ?? ''} className={selectClass} onChange={(event) => onChange(event.target.value)}>
          <option value="">Selecciona una variedad</option>
          {disponibles.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
        </select>
      </label>
    </div>
  );
}
