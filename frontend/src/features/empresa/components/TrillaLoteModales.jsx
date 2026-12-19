import { useState } from 'react';
import toast from 'react-hot-toast';
import { ClipboardCheck, FlaskConical, PackageCheck, Scale } from 'lucide-react';
import { ModalBase } from '@/components/modals';
import { Button, Input } from '@/components/ui';
import { estadosTrilla, validarPreparacion } from '@/context/empresa/modeloTrilla';
import { getErrorMessage } from '@/lib/httpErrors.js';
import { calcularEmpaque, empaquesOferta } from '../lib/configuracionOferta';

export const numeroTrilla = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 });
const fecha = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota' });
const formatearFecha = (valor) => Number.isFinite(Date.parse(valor)) ? fecha.format(new Date(valor)) : 'Sin registrar';
const peso = (valor) => valor == null || valor === '' ? 'Sin registrar' : `${numeroTrilla.format(valor)} kg`;
const selectClass = 'w-full rounded-lg border border-surface-300 bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-terracota/30';

function Dato({ titulo, children }) {
  return <div><dt className="text-xs text-surface-500">{titulo}</dt><dd className="mt-1 break-words text-sm font-medium text-surface-900">{children || 'Sin registrar'}</dd></div>;
}

function EncabezadoLote({ lote }) {
  return <div className="rounded-xl bg-surface-50 p-4">
    <p className="font-semibold text-surface-900">{lote.caficultor}</p>
    <p className="mt-1 text-sm text-surface-600">{lote.variedad || 'Variedad sin registrar'} · {peso(lote.kilosVendidos)} {lote.origenReal ? 'aceptados por la empresa' : 'vendidos'}</p>
  </div>;
}

export function RecepcionTrillaModal({ lote, laboratorios, onClose, onGuardar }) {
  const disponibles = laboratorios.filter((item) => item.activo !== false);
  const [form, setForm] = useState(() => ({
    pesoRecibido: lote.recepcion?.pesoRecibido ?? '',
    laboratorioId: lote.recepcion?.laboratorioId ?? '',
    observaciones: lote.recepcion?.observaciones ?? '',
  }));
  const [error, setError] = useState('');
  const [guardando,setGuardando] = useState(false);
  const cambiar = (campo, valor) => setForm((anterior) => ({ ...anterior, [campo]: valor }));
  const guardar = async (event) => {
    event.preventDefault();
    if(guardando)return;
    setGuardando(true);
    try {
      await onGuardar(lote.clave, form);
      toast.success(lote.origenReal ? 'Recepción registrada y enviada al laboratorio' : 'Recepción guardada como borrador local');
      onClose();
    } catch (err) { setError(getErrorMessage(err,'No se pudo guardar la recepción')); }
    finally {setGuardando(false);}
  };
  return <ModalBase isOpen title={`${lote.recepcion ? 'Editar recepción' : 'Recibir café'} · ${lote.codigo}`} onClose={onClose} size="2xl">
    <form onSubmit={guardar} className="space-y-5">
      <EncabezadoLote lote={lote} />
      <dl className="grid grid-cols-2 gap-4"><Dato titulo="Identificación">{lote.identificacion}</Dato><Dato titulo="Finca">{lote.finca}</Dato></dl>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Peso recibido (kg)" type="number" min="0.01" step="0.01" required value={form.pesoRecibido}
          onChange={(event) => cambiar('pesoRecibido', event.target.value)} />
        <div><label htmlFor="laboratorio-trilla" className="mb-1.5 block text-sm font-medium text-surface-700">Laboratorio responsable *</label>
          <select id="laboratorio-trilla" required className={selectClass} value={form.laboratorioId} onChange={(event) => cambiar('laboratorioId', event.target.value)}>
            <option value="">Selecciona un laboratorio</option>
            {disponibles.map((item) => <option key={item.id} value={item.id}>{item.nombre_laboratorio}</option>)}
          </select>
        </div>
      </div>
      {!disponibles.length && <p role="status" className="text-sm text-danger-700">No hay laboratorios disponibles vinculados a tu empresa.</p>}
      <div><label htmlFor="observaciones-recepcion" className="mb-1.5 block text-sm font-medium text-surface-700">Observaciones de recepción</label>
        <textarea id="observaciones-recepcion" maxLength={1500} rows={3} className={selectClass} value={form.observaciones}
          onChange={(event) => cambiar('observaciones', event.target.value)} placeholder="Condiciones del café, diferencias de peso o novedades" />
      </div>
      <p className="rounded-xl bg-brand-tint p-3 text-sm text-brand-terracota">
        {lote.origenReal ? 'La recepción quedará guardada en el backend y el laboratorio recibirá la segunda evaluación.' : 'La recepción y la selección del laboratorio se guardan solo en este navegador de prueba.'}
        {lote.recepcion && ' Al guardar de nuevo se requerirá un informe posterior a esta nueva recepción.'}
      </p>
      {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2 border-t border-surface-200 pt-4">
        <Button variant="outline" onClick={onClose}>Cancelar</Button>
        <Button type="submit" loading={guardando} disabled={!disponibles.length}><Scale className="h-4 w-4" aria-hidden="true" /> Guardar recepción</Button>
      </div>
    </form>
  </ModalBase>;
}

export function PreparacionTrillaModal({ lote, onClose, onGuardar }) {
  const [guardando,setGuardando] = useState(false);
  const [form, setForm] = useState(() => ({
    malla: lote.malla ?? '', norma: lote.norma ?? '', empaqueKg: lote.empaque_publicado_kg ?? lote.preparacion?.empaqueKg ?? '',
    excelsoKg: lote.preparacion?.excelsoKg ?? '', pasillasKg: lote.preparacion?.pasillasKg ?? '',
    observaciones: lote.preparacion?.observaciones ?? '',
  }));
  const [error, setError] = useState('');
  const cambiar = (campo, valor) => setForm((anterior) => ({ ...anterior, [campo]: valor }));
  const iniciada = lote.estado === 'en_trilla';
  const { sacos, restante } = calcularEmpaque(Number(form.excelsoKg), Number(form.empaqueKg));
  const guardar = async (event) => {
    event.preventDefault();
    if(guardando)return;
    const consolidar = event.nativeEvent.submitter?.value === 'consolidar';
    const mensaje = validarPreparacion(lote, form, consolidar);
    if (mensaje) { setError(mensaje); return; }
    setGuardando(true);
    try {
      await onGuardar(lote.clave, { ...form, norma: form.norma.trim() }, consolidar);
      toast.success(lote.origenReal ? (consolidar ? 'Trilla consolidada: excelso disponible para contenedor' : 'Avance de trilla registrado') : 'Preparación de prueba guardada');
      onClose();
    } catch (err) { setError(getErrorMessage(err,'No se pudo guardar la preparación')); }
    finally {setGuardando(false);}
  };
  return <ModalBase isOpen onClose={onClose} title={`${iniciada ? 'Trilla y consolidación' : 'Iniciar trilla'} · ${lote.codigo}`} size="2xl">
    <form onSubmit={guardar} className="space-y-5">
      <EncabezadoLote lote={lote} />
      <div className="flex items-center gap-3 rounded-xl border border-brand-teal/20 bg-brand-teal/5 p-3">
        <ClipboardCheck className="h-5 w-5 shrink-0 text-brand-teal" aria-hidden="true" />
        <div className="text-sm"><p className="font-semibold text-surface-900">Segunda evaluación aprobada</p>
          <p className="text-surface-600">{lote.laboratorio} · {lote.evaluacion?.codigo_analisis}</p></div>
      </div>
      <section className="space-y-3">
        <h3 className="font-semibold text-surface-900">Condiciones de preparación</h3>
        {lote.instrucciones_empaque && <p className="text-sm text-surface-600 whitespace-pre-line">Instrucciones publicadas: {lote.instrucciones_empaque}</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Malla de trilla" type="number" min="1" max="100" step="1" required value={form.malla} onChange={(event) => cambiar('malla', event.target.value)} />
          <Input label="Norma aplicable" maxLength={120} required value={form.norma} onChange={(event) => cambiar('norma', event.target.value)} placeholder="Norma acordada para el lote" />
        </div>
        <div><label htmlFor="empaque-trilla" className="mb-1.5 block text-sm font-medium text-surface-700">Empaque *</label>
          <select id="empaque-trilla" required disabled={Boolean(lote.empaque_publicado_kg)} className={selectClass} value={form.empaqueKg} onChange={(event) => cambiar('empaqueKg', event.target.value)}>
            <option value="">Selecciona el empaque</option>
            {empaquesOferta.map((kg) => <option key={kg} value={kg}>Saco de {kg} kg</option>)}
          </select>
        </div>
      </section>
      <section className="space-y-3 border-t border-surface-200 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-surface-900">Pesos del proceso</h3>
          <span className="text-sm text-surface-600">Recibido: <strong>{peso(lote.recepcion?.pesoRecibido)}</strong></span></div>
        {!iniciada && <p className="text-sm text-surface-500">Puedes registrar los pesos resultantes después de iniciar la trilla.</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Café seleccionado / excelso (kg)" type="number" min="0.01" step="0.01" value={form.excelsoKg} onChange={(event) => cambiar('excelsoKg', event.target.value)} />
          <Input label="Pasillas (kg)" type="number" min="0" step="0.01" value={form.pasillasKg} onChange={(event) => cambiar('pasillasKg', event.target.value)} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-surface-50 p-4"><p className="text-xs text-surface-500">Empaque calculado sobre el excelso</p>
            <p className="mt-1 text-sm font-semibold text-surface-900">{sacos} sacos completos{restante > 0 ? ` + 1 parcial de ${numeroTrilla.format(restante)} kg` : ''}</p></div>
          <div className="rounded-xl bg-brand-tint p-4"><p className="text-xs text-brand-terracota">Rendimiento automático</p>
            <p className="mt-1 text-sm font-semibold text-brand-terracota">{Number(form.excelsoKg)>0 ? `${numeroTrilla.format(Number(form.excelsoKg)/Number(lote.recepcion?.pesoRecibido)*100)} % de excelso` : 'Pendiente de pesos'}</p></div>
        </div>
      </section>
      <div><label htmlFor="notas-trilla" className="mb-1.5 block text-sm font-medium text-surface-700">Observaciones de consolidación</label>
        <textarea id="notas-trilla" rows={2} maxLength={1500} className={selectClass} value={form.observaciones} onChange={(event) => cambiar('observaciones', event.target.value)} /></div>
      {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2 border-t border-surface-200 pt-4">
        <Button variant="outline" onClick={onClose}>Cancelar</Button>
        <Button type="submit" value="guardar" loading={guardando} variant={iniciada ? 'outline' : 'primary'}>{iniciada ? 'Guardar avance' : 'Iniciar trilla'}</Button>
        {iniciada && <Button type="submit" disabled={guardando} value="consolidar"><PackageCheck className="h-4 w-4" aria-hidden="true" /> Confirmar consolidación</Button>}
      </div>
    </form>
  </ModalBase>;
}

export function DetalleTrillaModal({ lote, onClose, onSimular }) {
  const informe = lote.evaluacion;
  const simular = (conforme) => {
    try { onSimular(lote.clave, conforme); toast.success('Respuesta ficticia del laboratorio guardada'); }
    catch { toast.error('No se pudo guardar la respuesta de prueba.'); }
  };
  return <ModalBase isOpen onClose={onClose} title={`Detalle del lote · ${lote.codigo}`} size="2xl">
    <div className="space-y-5">
      <EncabezadoLote lote={lote} />
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Dato titulo="Estado">{estadosTrilla[lote.estado]}</Dato><Dato titulo="Identificación">{lote.identificacion}</Dato><Dato titulo="Contacto">{lote.telefono}</Dato>
        <Dato titulo="Finca">{lote.finca}</Dato><Dato titulo="Peso recibido">{peso(lote.recepcion?.pesoRecibido)}</Dato><Dato titulo="Recepción">{formatearFecha(lote.recepcion?.fecha)}</Dato>
        <Dato titulo="Laboratorio responsable">{lote.laboratorio}</Dato><Dato titulo="Malla de trilla">{lote.malla ? `Malla ${lote.malla}` : null}</Dato><Dato titulo="Norma">{lote.norma}</Dato>
      </dl>
      {lote.recepcion?.observaciones && <p className="rounded-lg bg-surface-50 p-3 text-sm text-surface-700">{lote.recepcion.observaciones}</p>}
      <section className="space-y-3 border-t border-surface-200 pt-4">
        <h3 className="flex items-center gap-2 font-semibold text-surface-900"><FlaskConical className="h-4 w-4 text-brand-terracota" aria-hidden="true" /> Segunda evaluación de laboratorio</h3>
        {informe ? <>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3"><Dato titulo="Informe">{informe.codigo_analisis}</Dato><Dato titulo="Analista">{informe.analista_nombre}</Dato>
            <Dato titulo="Fecha">{formatearFecha(informe.fecha_analisis)}</Dato><Dato titulo="Humedad">{informe.humedad_porcentaje != null ? `${numeroTrilla.format(informe.humedad_porcentaje)} %` : null}</Dato>
            <Dato titulo="Densidad">{informe.densidad_g_l != null ? `${numeroTrilla.format(informe.densidad_g_l)} g/L` : null}</Dato>
            <Dato titulo="Resultado">{informe.es_conforme === true ? 'Aprobado' : informe.es_conforme === false ? 'Rechazado' : 'Sin dictamen'}</Dato></dl>
          {informe.motivo_no_conformidad && <p className="rounded-lg bg-danger-50 p-3 text-sm text-danger-700">{informe.motivo_no_conformidad}</p>}
        </> : <p className="text-sm text-surface-600">{lote.recepcion ? 'Aún no hay un informe de segunda fase del laboratorio seleccionado posterior a esta recepción.' : 'Registra la recepción y selecciona el laboratorio para continuar.'}</p>}
      </section>
      {onSimular && lote.estado === 'en_evaluacion' && <section className="space-y-3 rounded-xl border border-brand-amber/30 bg-brand-amber/5 p-4">
        <h3 className="text-sm font-semibold text-surface-900">Simular respuesta del laboratorio</h3>
        <p className="text-xs text-surface-600">Solo modifica este escenario ficticio.</p>
        <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => simular(true)}>Simular aprobado</Button>
          <Button size="sm" variant="outline" onClick={() => simular(false)}>Simular rechazado</Button></div>
      </section>}
      {lote.preparacion && <section className="space-y-3 border-t border-surface-200 pt-4"><h3 className="font-semibold text-surface-900">Trilla y consolidación</h3>
        {!['en_trilla', 'consolidado'].includes(lote.estado) && <p role="status" className="text-sm text-danger-700">La preparación anterior ya no está autorizada por el informe vigente.</p>}
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3"><Dato titulo="Empaque">Saco de {lote.preparacion.empaqueKg} kg</Dato>
          <Dato titulo="Excelso">{peso(lote.preparacion.excelsoKg)}</Dato><Dato titulo="Pasillas">{peso(lote.preparacion.pasillasKg)}</Dato>
          <Dato titulo="Rendimiento de excelso">{Number(lote.preparacion.excelsoKg)>0 ? `${numeroTrilla.format(Number(lote.preparacion.excelsoKg)/Number(lote.recepcion.pesoRecibido)*100)} %` : 'Pendiente de pesos'}</Dato>
          <Dato titulo="Diferencia de peso / merma">{Number(lote.preparacion.excelsoKg)>0 ? peso(Number(lote.recepcion.pesoRecibido)-Number(lote.preparacion.excelsoKg)-Number(lote.preparacion.pasillasKg)) : null}</Dato></dl>
        {lote.preparacion.observaciones && <p className="text-sm text-surface-600">{lote.preparacion.observaciones}</p>}
      </section>}
      <div className="flex justify-end border-t border-surface-200 pt-4"><Button variant="outline" onClick={onClose}>Cerrar</Button></div>
    </div>
  </ModalBase>;
}
