import { useState } from 'react';
import { useBroker } from '@/hooks/useBroker';

export default function BrokerDataView({ title, description, rows = [], columns, children, renderActions, empty = 'Todavía no hay registros para tu cuenta.' }) {
  const { loading, error, refetch } = useBroker();
  const [search, setSearch] = useState('');
  const term = search.trim().toLocaleLowerCase();
  const visible = rows.filter(row => !term || columns.some(column => String(column.value(row) ?? '').toLocaleLowerCase().includes(term)));
  return <section className="space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-extrabold text-surface-900">{title}</h1><p className="mt-1 max-w-3xl text-sm text-surface-600">{description}</p></div>
      <button type="button" disabled={loading} onClick={refetch} className="rounded-xl border border-surface-200 px-4 py-2 text-sm font-semibold disabled:opacity-50">Actualizar</button></header>
    {loading ? <p role="status" className="rounded-xl bg-surface-50 p-5 text-sm">Cargando información…</p>
      : error ? <div role="alert" className="rounded-xl bg-danger-50 p-4 text-sm text-danger-700">{error}</div>
      : <>
        {children}
        <label className="block max-w-md text-sm font-semibold">Buscar<input type="search" value={search} onChange={event => setSearch(event.target.value)} className="mt-1 block w-full rounded-xl border border-surface-200 bg-white px-3 py-2 font-normal" /></label>
        <div className="overflow-x-auto rounded-2xl border border-surface-200 bg-white"><table className="w-full text-left text-sm"><thead className="bg-surface-50"><tr>{columns.map(column => <th key={column.label} className="whitespace-nowrap px-4 py-3">{column.label}</th>)}{renderActions && <th className="px-4 py-3">Detalle</th>}</tr></thead>
          <tbody className="divide-y divide-surface-100">{visible.map(row => <tr key={row.id}>{columns.map(column => <td key={column.label} className="px-4 py-3">{column.value(row) ?? 'Sin registrar'}</td>)}{renderActions && <td className="px-4 py-3">{renderActions(row)}</td>}</tr>)}</tbody></table>
          {!visible.length && <p className="p-8 text-center text-sm text-surface-500">{term ? 'No hay coincidencias para esta búsqueda.' : empty}</p>}
        </div>
      </>}
  </section>;
}
