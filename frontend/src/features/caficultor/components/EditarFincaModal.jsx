import { useEffect, useState } from 'react';
import { ModalBase } from '@/components/modals';
import { useCaficultor } from '@/hooks/useCaficultor';
import { getErrorMessage } from '@/lib/axios';
import { imageFileDataUrl } from '@/lib/imageFile';
import { initialFincaEdition, fincaEditionPayload } from '../lib/fincaEdicion';

const fieldClass = 'mt-1 block w-full rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm text-surface-900 focus:outline-none focus:ring-2 focus:ring-brand-terracota/25';
function Field({ label, children }) { return <label className="block text-sm font-medium text-surface-700">{label}{children}</label>; }

export default function EditarFincaModal({ isOpen, onClose, finca, onGuardar }) {
  const { consultarUbicaciones } = useCaficultor();
  const [form, setForm] = useState(() => initialFincaEdition(finca));
  const [catalogo, setCatalogo] = useState([]);
  const [catalogError, setCatalogError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [reading, setReading] = useState(false);
  const [imageChanged, setImageChanged] = useState(false);
  const busy = saving || reading;
  const change = (field,value) => setForm(previous => ({ ...previous, [field]:value }));
  const close = () => { if (!busy) onClose(); };
  useEffect(() => {
    const controller = new AbortController();
    consultarUbicaciones(controller.signal).then(data => {
      if (!controller.signal.aborted) { setCatalogo(data); setCatalogError(false); }
    }).catch(() => { if (!controller.signal.aborted) setCatalogError(true); });
    return () => controller.abort();
  }, [consultarUbicaciones,retry]);
  if (!isOpen || !finca) return null;
  const departamentos = catalogo.map(item => item.departamento);
  const municipios = catalogo.find(item => item.departamento === form.departamento)?.municipios || [];
  async function selectImage(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setReading(true); setError('');
    try { change('foto_portada_url', await imageFileDataUrl(file)); setImageChanged(true); }
    catch (failure) { setError(failure.message); }
    finally { setReading(false); event.target.value=''; }
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setError('');
    try {
      const payload = fincaEditionPayload(form);
      if (!imageChanged) delete payload.foto_portada_url;
      setSaving(true);
      await onGuardar({ id:finca.id, payload });
      onClose();
    } catch (failure) { setError(getErrorMessage(failure)); }
    finally { setSaving(false); }
  }
  return <ModalBase isOpen={isOpen} onClose={close} title="Editar finca" size="full">
    <form onSubmit={submit} className="space-y-5" aria-busy={busy}>
      <fieldset disabled={busy} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre de la finca *"><input required maxLength={100} value={form.nombre_finca} onChange={e=>change('nombre_finca',e.target.value)} className={fieldClass} /></Field>
          <Field label="Empresa vinculada"><input readOnly value={finca.empresa_nombre || 'Sin empresa vinculada'} className={`${fieldClass} bg-surface-50`} /><span className="mt-1 block text-xs text-surface-500">Asignada automáticamente desde tu cuenta.</span></Field>
        </div>
        <section className="space-y-3">
          <h3 className="font-semibold text-surface-900">Ubicación</h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="País"><input readOnly value="Colombia" className={`${fieldClass} bg-surface-50`} /></Field>
            <Field label="Departamento *"><select required value={form.departamento} className={fieldClass} onChange={e=>setForm(previous=>({...previous,departamento:e.target.value,municipio:'',vereda:''}))}>
              <option value="" disabled>Selecciona el departamento</option>
              {form.departamento && !departamentos.includes(form.departamento) && <option value={form.departamento}>{form.departamento}</option>}
              {departamentos.map(name=><option key={name}>{name}</option>)}
            </select></Field>
            <Field label="Municipio *"><select required value={form.municipio} disabled={!form.departamento} className={fieldClass} onChange={e=>change('municipio',e.target.value)}>
              <option value="" disabled>Selecciona el municipio</option>
              {form.municipio && !municipios.includes(form.municipio) && <option value={form.municipio}>{form.municipio}</option>}
              {municipios.map(name=><option key={name}>{name}</option>)}
            </select></Field>
            <Field label="Vereda *"><input required maxLength={100} value={form.vereda} onChange={e=>change('vereda',e.target.value)} className={fieldClass} /></Field>
            <Field label="Latitud"><input type="number" min={-90} max={90} step="0.00000001" value={form.latitud} onChange={e=>change('latitud',e.target.value)} className={fieldClass} /></Field>
            <Field label="Longitud"><input type="number" min={-180} max={180} step="0.00000001" value={form.longitud} onChange={e=>change('longitud',e.target.value)} className={fieldClass} /></Field>
          </div>
          {catalogError && <p role="alert" className="text-sm text-danger-700">No se pudo cargar el catálogo. Se conserva tu ubicación actual. <button type="button" className="underline" onClick={()=>setRetry(value=>value+1)}>Reintentar</button></p>}
        </section>
        <section className="space-y-3">
          <h3 className="font-semibold text-surface-900">Áreas y manejo de la finca</h3>
          <p className="text-xs text-surface-500">Todas las áreas se guardan en hectáreas (ha). Su suma puede ser menor al área total si hay terreno destinado a otros usos.</p>
          {finca.area_cafe_hectareas == null && <p className="text-xs text-surface-500">En esta finca aún no se ha guardado la distribución de áreas por separado. Revisa los valores antes de guardar.</p>}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[['area_total_hectareas','Área total (ha) *'],['area_cafe_hectareas','Café sembrado (ha) *'],['area_otros_cultivos_hectareas','Otros cultivos (ha) *'],['area_protegida_hectareas','Conservación ambiental (ha) *']].map(([key,label])=><Field key={key} label={label}><input type="number" min={key==='area_total_hectareas'?0.01:0} max={9999.99} step="0.01" required value={form[key]} onChange={e=>change(key,e.target.value)} className={fieldClass} /></Field>)}
            <Field label="Altura (msnm) *"><input type="number" required min={800} max={2800} step={1} value={form.altitud_msnm} onChange={e=>change('altitud_msnm',e.target.value)} className={fieldClass} /></Field>
            <Field label="Tipo de manejo *"><select required value={form.tipo_manejo} onChange={e=>change('tipo_manejo',e.target.value)} className={fieldClass}><option value="CONVENCIONAL">Convencional</option><option value="ORGANICO">Orgánico</option><option value="EN_TRANSICION">En transición</option></select></Field>
          </div>
          <Field label="Historia familiar de la finca"><textarea rows={3} value={form.historia_familiar} onChange={e=>change('historia_familiar',e.target.value)} className={fieldClass} /></Field>
        </section>
        <section className="space-y-3 rounded-xl border border-surface-200 p-4">
          <h3 className="font-semibold text-surface-900">Imagen de la finca</h3>
          {form.foto_portada_url ? <img src={form.foto_portada_url} alt="Vista previa de la imagen de la finca" className="h-44 w-full rounded-lg bg-surface-50 object-contain" /> : <p className="text-sm text-surface-500">Sin imagen registrada.</p>}
          <Field label="Reemplazar imagen"><input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={selectImage} className="mt-2 block w-full text-sm text-surface-600" /></Field>
          <p className="text-xs text-surface-500">JPG, PNG, WebP o AVIF, máximo 5 MB. La imagen se comprime al guardar.</p>
          {form.foto_portada_url && <button type="button" className="text-sm font-semibold text-danger-700 underline" onClick={()=>{ change('foto_portada_url',null); setImageChanged(true); }}>Quitar imagen</button>}
        </section>
      </fieldset>
      {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
      <div className="flex justify-end gap-3 border-t border-surface-200 pt-4">
        <button type="button" disabled={busy} onClick={close} className="rounded-lg border border-surface-300 px-4 py-2 text-sm disabled:opacity-50">Cancelar</button>
        <button type="submit" disabled={busy} className="rounded-lg bg-brand-terracota px-4 py-2 text-sm font-semibold text-white hover:bg-brand-terracota-dark disabled:opacity-50">{reading?'Preparando imagen…':saving?'Guardando…':'Guardar cambios'}</button>
      </div>
    </form>
  </ModalBase>;
}
