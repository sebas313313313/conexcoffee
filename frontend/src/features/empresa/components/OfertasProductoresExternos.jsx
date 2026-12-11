import { useEffect, useState } from 'react';
import { Button } from '@/components/ui';
import { useEmpresa } from '@/hooks/useEmpresa';
import { getErrorMessage } from '@/lib/axios';

const number = new Intl.NumberFormat('es-CO');
const currency = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' });
const date = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeZone: 'America/Bogota' });
const processes = { LAVADO: 'Lavado', NATURAL: 'Natural', HONEY: 'Honey', ANAEROBICO: 'Anaeróbico', DOBLE_FERMENTACION: 'Doble fermentación', OTRO: 'Otro' };

export default function OfertasProductoresExternos() {
  const { listarOfertasExternas, invitarProductorExterno, aceptarOfertaExterna } = useEmpresa();
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState({ ofertas: [], hayMas: false });
  const [listError, setListError] = useState('');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [acceptingOffer, setAcceptingOffer] = useState(null);
  const [accountForm, setAccountForm] = useState({
    tipo_documento: 'CC',
    numero_documento: '',
    genero: 'Prefiero no responder',
    contrasena: '',
  });
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState(null);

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
    setSelected(null);
    setPage(next);
  }

  async function invite() {
    setSending(true);
    setNotice(null);
    try {
      await invitarProductorExterno(selected);
      setNotice({ text: 'Invitación enviada. La oferta queda reservada mientras el productor decide.' });
    } catch (error) {
      setNotice({ text: getErrorMessage(error), error: true });
    } finally {
      setSelected(null);
      setSending(false);
      reload();
    }
  }

  async function acceptDirect(event) {
    event.preventDefault();
    setSending(true);
    setNotice(null);
    try {
      const created = await aceptarOfertaExterna(acceptingOffer.id, accountForm);
      setNotice({
        text: `Cuenta creada para ${created.productor_nombre} (${created.correo_electronico}) y vinculada a ${created.empresa}. ${created.correo_enviado ? 'Se envió correo con su acceso.' : 'Comparte la contraseña asignada con el productor para que pueda iniciar sesión.'}`,
      });
      setAcceptingOffer(null);
      setAccountForm({ tipo_documento: 'CC', numero_documento: '', genero: 'Prefiero no responder', contrasena: '' });
      reload();
    } catch (error) {
      setNotice({ text: getErrorMessage(error), error: true });
    } finally {
      setSending(false);
    }
  }

  return (
    <section aria-labelledby="ofertas-externas" className="space-y-4 rounded-2xl border border-surface-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="ofertas-externas" className="text-lg font-bold text-surface-900">Ofertas de productores sin cuenta</h2>
          <p className="mt-1 text-sm text-surface-600">Invita a un productor para iniciar su vinculación. La reserva dura hasta tres días, según la vigencia de la oferta.</p>
        </div>
        <Button size="sm" variant="outline" onClick={reload} disabled={loading || sending}>Actualizar</Button>
      </div>
      {notice && <p role={notice.error ? 'alert' : 'status'} className={`text-sm ${notice.error ? 'text-danger-700' : 'text-surface-700'}`}>{notice.text}</p>}
      {loading ? <p role="status" className="text-sm">Cargando ofertas…</p> : listError ? <p role="alert" className="text-sm text-danger-700">{listError}</p> : (
        <>
          {!result.ofertas.length && <p className="text-sm text-surface-600">Por ahora no hay ofertas en esta página.</p>}
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {result.ofertas.map((offer) => (
              <li key={offer.id} className="flex flex-col gap-3 rounded-xl border border-surface-200 p-4">
                <div>
                  <h3 className="font-bold text-surface-900">{offer.variedad} · {processes[offer.proceso]}</h3>
                  <p className="text-sm text-surface-600">{offer.municipio}, {offer.departamento}</p>
                </div>
                <p className="text-sm">{number.format(offer.cantidad_sacos)} sacos · {number.format(offer.peso_total_kg)} kg<br />{currency.format(offer.precio_kg_cop)} por kg</p>
                {offer.imagenes_almacenamiento?.length > 0 && <div>
                  <p className="mb-2 text-xs font-semibold text-surface-700">Almacenamiento del café</p>
                  <div className="grid grid-cols-3 gap-2">{offer.imagenes_almacenamiento.map((url, index) => <a key={url} href={url} target="_blank" rel="noopener noreferrer" aria-label={`Ampliar foto de almacenamiento ${index + 1}`}>
                    <img src={url} alt={`Almacenamiento del café, foto ${index + 1}`} loading="lazy" className="h-24 w-full rounded-lg object-cover" />
                  </a>)}</div>
                </div>}
                {offer.estado === 'VINCULADA' ? <p className="text-sm font-semibold text-surface-700">{offer.productor_vinculado} · Productor vinculado</p>
                  : offer.estado === 'INVITADA' ? <p className="text-sm font-semibold text-surface-700">Invitación pendiente</p> : (
                    <>
                      <p className="text-xs text-surface-600">Vence el {date.format(new Date(offer.vence_en))}</p>
                      {acceptingOffer?.id === offer.id ? (
                        <form onSubmit={acceptDirect} className="space-y-2.5 rounded-lg bg-surface-50 p-3">
                          <p className="text-xs font-semibold text-surface-800">Crear cuenta de caficultor y vincular a tu empresa</p>
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              value={accountForm.tipo_documento}
                              onChange={(e) => setAccountForm((prev) => ({ ...prev, tipo_documento: e.target.value }))}
                              className="rounded-lg border border-surface-200 bg-white px-2 py-1.5 text-xs"
                            >
                              <option value="CC">CC</option>
                              <option value="CE">CE</option>
                              <option value="NIT">NIT</option>
                              <option value="PASAPORTE">PASAPORTE</option>
                            </select>
                            <input
                              type="text"
                              required
                              placeholder="N° documento"
                              value={accountForm.numero_documento}
                              onChange={(e) => setAccountForm((prev) => ({ ...prev, numero_documento: e.target.value }))}
                              className="rounded-lg border border-surface-200 bg-white px-2 py-1.5 text-xs"
                            />
                          </div>
                          <select
                            value={accountForm.genero}
                            onChange={(e) => setAccountForm((prev) => ({ ...prev, genero: e.target.value }))}
                            className="w-full rounded-lg border border-surface-200 bg-white px-2 py-1.5 text-xs"
                          >
                            <option value="Prefiero no responder">Género: Prefiero no responder</option>
                            <option value="Masculino">Masculino</option>
                            <option value="Femenino">Femenino</option>
                            <option value="Otro">Otro</option>
                          </select>
                          <input
                            type="password"
                            required
                            minLength={8}
                            placeholder="Contraseña para el productor (mín. 8 caracteres)"
                            value={accountForm.contrasena}
                            onChange={(e) => setAccountForm((prev) => ({ ...prev, contrasena: e.target.value }))}
                            className="w-full rounded-lg border border-surface-200 bg-white px-2 py-1.5 text-xs"
                          />
                          <div className="flex flex-wrap gap-2">
                            <Button size="sm" type="submit" loading={sending}>Aceptar y crear cuenta</Button>
                            <Button size="sm" type="button" variant="ghost" disabled={sending} onClick={() => setAcceptingOffer(null)}>Cancelar</Button>
                          </div>
                        </form>
                      ) : selected === offer.id ? (
                        <div className="space-y-2">
                          <p className="text-sm">Le enviaremos una invitación en nombre de tu empresa.</p>
                          <div className="flex flex-wrap gap-2">
                            <Button size="sm" loading={sending} onClick={invite}>Enviar invitación</Button>
                            <Button size="sm" variant="ghost" disabled={sending} onClick={() => setSelected(null)}>Cancelar</Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" disabled={sending} onClick={() => { setSelected(null); setAcceptingOffer(offer); }}>
                            Aceptar y crear cuenta
                          </Button>
                          <Button size="sm" variant="outline" disabled={sending} onClick={() => setSelected(offer.id)}>
                            Invitar
                          </Button>
                        </div>
                      )}
                    </>
                  )}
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
    </section>
  );
}
