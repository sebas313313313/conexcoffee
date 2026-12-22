import { useEffect, useState } from 'react';
import { ModalBase } from '@/components/modals';
import { Button, Input } from '@/components/ui';
import { useEmpresa } from '@/hooks/useEmpresa';
import { getErrorMessage } from '@/lib/httpErrors.js';
import AccesoProductorWhatsApp from './AccesoProductorWhatsApp';
import DetalleOfertaLibreModal, { DatosOferta } from './DetalleOfertaLibreModal';

const number = new Intl.NumberFormat('es-CO');
const currency = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' });
const date = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeZone: 'America/Bogota' });
const time = new Intl.DateTimeFormat('es-CO', { timeStyle: 'short', timeZone: 'America/Bogota' });
const processes = { LAVADO: 'Lavado', NATURAL: 'Natural', HONEY: 'Honey', ANAEROBICO: 'Anaeróbico', DOBLE_FERMENTACION: 'Doble fermentación', OTRO: 'Otro' };
const photoLabels = ['Cultivo', 'Finca', 'Almacenamiento'];

function offerStatus(offer) {
  if (offer.estado === 'VINCULADA') return 'Productor vinculado';
  if (offer.estado === 'INVITADA') return 'Invitación pendiente';
  return 'Disponible';
}

function offerFields(offer) {
  return [
    ['Variedad', offer.variedad],
    ['Proceso', processes[offer.proceso] ?? offer.proceso],
    ['Estado', offerStatus(offer)],
    ['Departamento', offer.departamento],
    ['Municipio', offer.municipio],
    ['Número de sacos', number.format(offer.cantidad_sacos)],
    ['Peso total', `${number.format(offer.peso_total_kg)} kg`],
    ['Precio por kilogramo', currency.format(offer.precio_kg_cop)],
    ['Publicada el', offer.publicada_en && date.format(new Date(offer.publicada_en))],
    ['Vence el', offer.vence_en && date.format(new Date(offer.vence_en))],
  ];
}

export default function OfertasProductoresExternos() {
  const { listarOfertasExternas, invitarProductorExterno, prepararAceptacionOfertaExterna, aceptarOfertaExterna } = useEmpresa();
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState({ ofertas: [], hayMas: false });
  const [listError, setListError] = useState('');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [contact, setContact] = useState(null);
  const [confirmInvite, setConfirmInvite] = useState(false);
  const [sending, setSending] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const [notice, setNotice] = useState('');
  const [accesoCreado, setAccesoCreado] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    listarOfertasExternas(page, controller.signal).then((data) => {
      if (!controller.signal.aborted) {
        setResult(data);
        setListError('');
        setLoading(false);
      }
    }).catch((error) => {
      if (!controller.signal.aborted) {
        setListError(getErrorMessage(error));
        setLoading(false);
      }
    });
    return () => controller.abort();
  }, [listarOfertasExternas, page, refresh]);

  function reload() {
    setLoading(true);
    setRefresh((value) => value + 1);
  }

  function changePage(next) {
    setLoading(true);
    setPage(next);
  }

  function closeDialog() {
    setSelected(null);
    setContact(null);
    setConfirmInvite(false);
    setDialogError('');
  }

  function openDetail(offer, invite = false) {
    setNotice('');
    setSelected(offer);
    setConfirmInvite(invite);
  }

  async function invite() {
    setSending(true);
    setDialogError('');
    try {
      await invitarProductorExterno(selected.id);
      setNotice('Invitación enviada. La oferta queda reservada mientras el productor decide.');
      closeDialog();
      reload();
    } catch (error) {
      setDialogError(getErrorMessage(error));
    } finally {
      setSending(false);
    }
  }

  async function prepareAccount(offer) {
    setSending(true);
    setDialogError('');
    try {
      setContact(await prepararAceptacionOfertaExterna(offer.id));
    } catch (error) {
      setDialogError(getErrorMessage(error));
    } finally {
      setSending(false);
    }
  }

  async function acceptDirect(event) {
    event.preventDefault();
    if (sending) return;
    const form = event.currentTarget;
    const contrasena = new FormData(form).get('contrasena');
    setSending(true);
    setDialogError('');
    try {
      const created = await aceptarOfertaExterna(selected.id, contrasena);
      setAccesoCreado({ nombre: created.productor_nombre, empresa: created.empresa, correo: created.correo_electronico, telefono: contact.telefono_movil, contrasena });
      form.reset();
      setNotice(`Cuenta creada para ${created.productor_nombre} y vinculada a ${created.empresa}.`);
      closeDialog();
      reload();
    } catch (error) {
      setDialogError(getErrorMessage(error));
    } finally {
      setSending(false);
    }
  }

  const closeWhenIdle = () => { if (!sending) closeDialog(); };

  return (
    <section aria-labelledby="ofertas-externas" className="space-y-4 rounded-2xl border border-surface-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="ofertas-externas" className="text-lg font-bold text-surface-900">Ofertas de productores sin cuenta</h2>
          <p className="mt-1 text-sm text-surface-600">Consulta el café publicado y elige cómo vincular al productor con tu empresa.</p>
        </div>
        <Button size="sm" variant="outline" onClick={reload} disabled={loading || sending}>Actualizar</Button>
      </div>
      {notice && <p role="status" className="text-sm text-surface-700">{notice}</p>}
      {loading ? <p role="status" className="text-sm">Cargando ofertas…</p> : listError ? <p role="alert" className="text-sm text-danger-700">{listError}</p> : (
        <>
          {!result.ofertas.length && <p className="text-sm text-surface-600">Por ahora no hay ofertas en esta página.</p>}
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {result.ofertas.map((offer) => (
              <li key={offer.id} className="flex flex-col gap-3 rounded-xl border border-surface-200 p-4">
                <div>
                  <h3 className="font-bold text-surface-900">
                    <button type="button" onClick={() => openDetail(offer)} className="cursor-pointer text-left hover:text-brand-terracota hover:underline">
                      {offer.variedad} · {processes[offer.proceso] ?? offer.proceso}
                    </button>
                  </h3>
                  <p className="text-sm text-surface-600">{offer.municipio}, {offer.departamento}</p>
                </div>
                <p className="text-sm">{number.format(offer.cantidad_sacos)} sacos · {number.format(offer.peso_total_kg)} kg<br />{currency.format(offer.precio_kg_cop)} por kg</p>
                <p className="text-xs text-surface-600">
                  {offer.estado === 'DISPONIBLE' ? `Vence el ${date.format(new Date(offer.vence_en))}` : offerStatus(offer)}
                </p>
                <div className="mt-auto flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => openDetail(offer)}>Ver detalle</Button>
                  {offer.estado === 'DISPONIBLE' && (offer.permite_vinculacion_directa ? (
                    <Button size="sm" onClick={() => { openDetail(offer); void prepareAccount(offer); }}>Aceptar y crear cuenta</Button>
                  ) : <Button size="sm" onClick={() => openDetail(offer, true)}>Invitar</Button>)}
                </div>
              </li>
            ))}
          </ul>
          {(page > 1 || result.hayMas) && <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" disabled={page === 1 || sending} onClick={() => changePage(page - 1)}>Anterior</Button>
            <span className="text-sm">Página {page}</span>
            <Button size="sm" variant="outline" disabled={!result.hayMas || sending} onClick={() => changePage(page + 1)}>Siguiente</Button>
          </div>}
        </>
      )}
      {selected && !contact && (
        <DetalleOfertaLibreModal
          isOpen onClose={closeWhenIdle} subtitle={selected.variedad} fields={offerFields(selected)}
          photos={selected.imagenes_almacenamiento} photoLabels={selected.fotos_clasificadas ? photoLabels : undefined}
        >
          {dialogError && <p role="alert" className="w-full text-sm text-danger-700">{dialogError}</p>}
          {confirmInvite && <p className="w-full text-sm text-surface-700">Enviaremos una invitación por correo en nombre de tu empresa. La reserva dura hasta tres días.</p>}
          {selected.estado === 'DISPONIBLE' && !selected.permite_vinculacion_directa && !confirmInvite && (
            <p className="w-full text-sm text-surface-700">Esta oferta se publicó sin cédula. El productor podrá registrarla al aceptar la invitación.</p>
          )}
          <Button size="sm" variant="ghost" disabled={sending} onClick={closeDialog}>Cerrar</Button>
          {selected.estado === 'DISPONIBLE' && (confirmInvite ? <Button size="sm" loading={sending} onClick={invite}>Enviar invitación</Button> : (
            <>
              <Button size="sm" variant="outline" disabled={sending} onClick={() => { setConfirmInvite(true); setDialogError(''); }}>Invitar al productor</Button>
              {selected.permite_vinculacion_directa && <Button size="sm" loading={sending} onClick={() => prepareAccount(selected)}>Aceptar y crear cuenta</Button>}
            </>
          ))}
        </DetalleOfertaLibreModal>
      )}
      {selected && contact && (
        <ModalBase isOpen onClose={closeWhenIdle} size="lg" title="Aceptar oferta y crear cuenta">
          <form onSubmit={acceptDirect} className="space-y-4">
            <DatosOferta fields={[
              ['Productor', `${contact.nombres} ${contact.apellidos}`],
              ['Cédula de ciudadanía', contact.numero_documento],
              ['Teléfono', contact.telefono_movil],
              ['Correo electrónico', contact.correo_electronico],
            ]} />
            <p className="text-sm text-surface-600">Tu empresa tiene reservada la oferta hasta las {time.format(new Date(contact.reserva_vence_en))} mientras creas la cuenta.</p>
            <Input id="contrasena-productor-externo" name="contrasena" label="Crear contraseña" type="password" autoComplete="new-password" minLength={8} maxLength={72} aria-describedby="contrasena-productor-ayuda" disabled={sending} required />
            <p id="contrasena-productor-ayuda" className="text-xs text-surface-600">Mínimo 8 caracteres. Esta será su contraseña de acceso; no tendrá que cambiarla al entrar. Después podrás compartir los datos por tu WhatsApp personal.</p>
            {dialogError && <p role="alert" className="text-sm text-danger-700">{dialogError}</p>}
            <div className="flex flex-wrap justify-end gap-2 border-t border-surface-200 pt-4">
              <Button size="sm" variant="ghost" disabled={sending} onClick={closeDialog}>Cancelar</Button>
              <Button size="sm" type="submit" loading={sending}>Aceptar y crear cuenta</Button>
            </div>
          </form>
        </ModalBase>
      )}
      {accesoCreado && <AccesoProductorWhatsApp acceso={accesoCreado} onClose={() => setAccesoCreado(null)} />}
    </section>
  );
}
