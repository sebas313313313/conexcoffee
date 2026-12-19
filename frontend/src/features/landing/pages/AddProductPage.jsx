import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Button, Captcha, Input } from '@/components/ui';
import { useOfertasExternas } from '@/hooks/useOfertasExternas';
import { getErrorMessage } from '@/lib/httpErrors.js';
import { imageFileDataUrl } from '@/lib/imageFile';
import ReenviarConfirmacionOferta from '../components/ReenviarConfirmacionOferta';
import UbicacionOfertaFields from '../components/UbicacionOfertaFields';

const CONDITIONS_VERSION = '2026-12-16';
const MIN_WEIGHT_KG = 250;
const KG_PER_LOAD = 125;
const MAX_PRICE_COP = 999999999999.99;
const priceUnits = {
  kilo: 'Por kilogramo de café verde',
  carga: `Por carga (${KG_PER_LOAD} kg)`,
};
const photoFields = [
  { id: 'cultivo', label: 'Foto del cultivo', description: 'Muestra las plantas de café.' },
  { id: 'finca', label: 'Foto de la finca', description: 'Muestra la finca o su entorno.' },
  { id: 'almacenamiento', label: 'Foto del almacenamiento', description: 'Muestra dónde guardas el café y en qué condiciones.' },
];
const processes = {
  LAVADO: 'Lavado', NATURAL: 'Natural', HONEY: 'Honey', ANAEROBICO: 'Anaeróbico',
  DOBLE_FERMENTACION: 'Doble fermentación', OTRO: 'Otro',
};
const date = new Intl.DateTimeFormat('es-CO', { dateStyle: 'long', timeZone: 'America/Bogota' });
const currency = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' });

function pricePerKg(unit, amount) {
  const price = Number(amount);
  const kilos = unit === 'carga' ? KG_PER_LOAD : 1;
  if (!Object.hasOwn(priceUnits, unit) || !Number.isFinite(price) || price < kilos / 100 || price > MAX_PRICE_COP) return null;

  return Math.round(price * 100 / kilos) / 100;
}

function SelectField({ name, label, options, onChange }) {
  return (
    <label className="block text-sm font-medium text-surface-700">
      {label}
      <select name={name} onChange={onChange} required defaultValue="" className="mt-1.5 w-full rounded-lg border border-surface-300 bg-white px-3.5 py-2.5 text-surface-900">
        <option value="" disabled>Selecciona una opción</option>
        {Object.entries(options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>
  );
}

function OfferFields({ photos, onPhotoChange, disabled }) {
  const [priceUnit, setPriceUnit] = useState('');
  const [expectedPrice, setExpectedPrice] = useState('');
  const priceLabel = priceUnit === 'carga' ? 'Precio por carga (COP)' : 'Precio por kilogramo de café verde (COP)';
  const equivalent = pricePerKg(priceUnit, expectedPrice);

  function changePriceUnit(event) {
    setPriceUnit(event.target.value);
    setExpectedPrice('');
  }

  return (
    <>
      <fieldset>
        <legend className="mb-3 font-semibold">Datos de contacto</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input name="nombres" label="Nombres" autoComplete="given-name" maxLength={100} required />
          <Input name="apellidos" label="Apellidos" autoComplete="family-name" maxLength={100} required />
          <Input name="correo_electronico" label="Correo electrónico" type="email" autoComplete="email" maxLength={150} required />
          <Input name="telefono_movil" label="Celular" type="tel" autoComplete="tel" minLength={7} maxLength={20} required />
          <Input name="numero_documento" label="Cédula de ciudadanía" inputMode="numeric" pattern="[0-9]+" maxLength={25} required />
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-3 font-semibold">Café disponible</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <UbicacionOfertaFields disabled={disabled} />
          <Input name="variedad" label="Variedad" maxLength={100} required />
          <SelectField name="proceso" label="Proceso" options={processes} />
          <Input name="cantidad_sacos" label="Número de sacos" type="number" min="1" max="2147483647" step="1" required />
          <div>
            <Input name="peso_total_kg" label="Peso total (kg)" type="number" min={MIN_WEIGHT_KG} max="99999999.99" step="0.01" aria-describedby="oferta-peso-ayuda" required />
            <p id="oferta-peso-ayuda" className="mt-1.5 text-xs text-surface-600">El mínimo para publicar es de {MIN_WEIGHT_KG} kg.</p>
          </div>
          <div className="grid items-start gap-4 sm:col-span-2 sm:grid-cols-2">
            <SelectField name="unidad_precio" label="¿Cómo quieres cobrar?" options={priceUnits} onChange={changePriceUnit} />
            <div>
              <Input
                id="precio-esperado-oferta"
                name="precio_esperado_cop"
                label={priceUnit ? priceLabel : 'Precio esperado (COP)'}
                type="number"
                min={priceUnit === 'carga' ? KG_PER_LOAD / 100 : 0.01}
                max={MAX_PRICE_COP}
                step="0.01"
                value={expectedPrice}
                onChange={event => setExpectedPrice(event.target.value)}
                aria-describedby={priceUnit === 'carga' ? 'oferta-precio-equivalente' : undefined}
                disabled={!priceUnit}
                required
              />
              {priceUnit === 'carga' && <p id="oferta-precio-equivalente" className="mt-1.5 text-xs text-surface-600">
                {equivalent === null ? `La carga equivale a ${KG_PER_LOAD} kg. La oferta mostrará el precio por kilogramo.`
                  : `En la oferta se mostrará ${currency.format(equivalent)} por kilogramo.`}
              </p>}
            </div>
          </div>
        </div>
      </fieldset>
      <fieldset disabled={disabled} aria-describedby="oferta-fotos-ayuda">
        <legend className="mb-2 font-semibold">Fotos de la oferta *</legend>
        <p id="oferta-fotos-ayuda" className="mb-3 text-sm text-surface-600">Adjunta una foto diferente para cada categoría. Las tres son obligatorias. JPG, PNG, WebP o AVIF, máximo 5 MB por imagen.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          {photoFields.map(({ id, label, description }, index) => (
            <div key={id} className="min-w-0 rounded-lg border border-surface-200 p-3">
              <label htmlFor={`oferta-foto-${id}`} className="block text-sm font-semibold text-surface-700">{label} *</label>
              <p id={`oferta-foto-${id}-ayuda`} className="mt-1 text-xs text-surface-600">{description}</p>
              {photos[index] && <img src={photos[index]} alt={`Vista previa: ${label.toLowerCase()}`} className="mt-2 h-32 w-full rounded-lg object-cover" />}
              <input
                id={`oferta-foto-${id}`}
                type="file"
                aria-describedby={`oferta-foto-${id}-ayuda`}
                required
                accept="image/jpeg,image/png,image/webp,image/avif"
                onChange={event => onPhotoChange(index, event.currentTarget)}
                className="mt-3 block w-full text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-surface-100 file:px-2 file:py-2 file:text-surface-700"
              />
            </div>
          ))}
        </div>
        <p className="mt-2 text-sm text-surface-500" aria-live="polite">{photos.filter(Boolean).length} de {photoFields.length} imágenes seleccionadas.</p>
      </fieldset>
      <label className="flex items-start gap-3 rounded-lg bg-surface-50 p-4 text-sm text-surface-700">
        <input name="acepta_condiciones" className="mt-1" type="checkbox" required />
        <span>Mi oferta estará visible para las empresas exportadoras durante 15 días desde que confirme mi correo. Autorizo compartir mi cédula y mis datos de contacto con la empresa que reserve esta oferta para crear mi cuenta de caficultor. Publicar la oferta no garantiza la compra del café.</span>
      </label>
      <Link to="/privacy" target="_blank" rel="noopener noreferrer" className="text-sm text-brand-terracota underline">Política de privacidad</Link>
    </>
  );
}

function AccountFields() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <SelectField name="tipo_documento" label="Tipo de documento" options={{ CC: 'Cédula de ciudadanía', CE: 'Cédula de extranjería', NIT: 'NIT', PASAPORTE: 'Pasaporte' }} />
      <Input name="numero_documento" label="Número de documento" maxLength={25} required />
      <SelectField name="genero" label="Género" options={{ Masculino: 'Masculino', Femenino: 'Femenino', Otro: 'Otro', 'Prefiero no responder': 'Prefiero no responder' }} />
      <Input name="contrasena" label="Contraseña (mínimo 12 caracteres)" type="password" minLength={12} maxLength={72} autoComplete="new-password" required />
      <Input name="confirmar_contrasena" label="Repite tu contraseña" type="password" minLength={12} maxLength={72} autoComplete="new-password" required />
    </div>
  );
}

export default function AddProductPage({ mode = 'publicar' }) {
  const { hash } = useLocation();
  const token = hash.slice(1);
  const validToken = /^[a-f0-9]{64}$/.test(token);
  const { enviarOferta, confirmarOferta, consultarInvitacion, aceptarInvitacion } = useOfertasExternas();
  const [invitation, setInvitation] = useState(null);
  const [invitationError, setInvitationError] = useState('');
  const [captcha, setCaptcha] = useState('');
  const [captchaKey, setCaptchaKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [photos, setPhotos] = useState(() => photoFields.map(() => null));
  const [readingPhoto, setReadingPhoto] = useState(false);
  const accepting = mode === 'invitacion';
  const confirming = mode === 'confirmar';
  const requireCaptcha = import.meta.env.PROD && !confirming;

  async function selectPhoto(index, input) {
    const file = input.files?.[0];
    setPhotos(previous => previous.map((photo, position) => position === index ? null : photo));
    if (!file) return;
    setReadingPhoto(true); setError('');
    try {
      const photo = await imageFileDataUrl(file);
      if (photos.some((existing, position) => position !== index && existing === photo)) throw new Error('Usa una foto diferente para el cultivo, la finca y el almacenamiento.');
      setPhotos(previous => previous.map((existing, position) => position === index ? photo : existing));
    } catch (failure) {
      input.value = '';
      setError(failure.message);
    }
    finally { setReadingPhoto(false); }
  }

  useEffect(() => {
    if (!accepting || !validToken) return undefined;
    const controller = new AbortController();
    consultarInvitacion(token, controller.signal).then(setInvitation).catch((failure) => {
      if (!controller.signal.aborted) setInvitationError(getErrorMessage(failure));
    });
    return () => controller.abort();
  }, [accepting, validToken, token, consultarInvitacion]);

  async function submit(event) {
    event.preventDefault();
    if (busy || readingPhoto) return;
    const {
      confirmar_contrasena,
      unidad_precio,
      precio_esperado_cop,
      'cf-turnstile-response': _turnstile,
      ...fields
    } = Object.fromEntries(new FormData(event.currentTarget));
    const publishing = !accepting && !confirming;
    const price = pricePerKg(unidad_precio, precio_esperado_cop);
    if (publishing && photos.some(photo => !photo)) {
      setError('Adjunta las fotos del cultivo, la finca y el almacenamiento.');
      return;
    }
    if (publishing && (!fields.departamento || !fields.municipio)) {
      setError('Selecciona el departamento y el municipio de origen. Si el catálogo no está disponible, pulsa Reintentar.');
      return;
    }
    if (publishing && (!Number.isFinite(Number(fields.peso_total_kg)) || Number(fields.peso_total_kg) < MIN_WEIGHT_KG)) {
      setError(`Ingresa un peso total de al menos ${MIN_WEIGHT_KG} kg.`);
      return;
    }
    if (publishing && price === null) {
      setError('Selecciona cómo quieres cobrar e ingresa un precio válido.');
      return;
    }
    if (accepting && fields.contrasena !== confirmar_contrasena) {
      setError('Las contraseñas deben coincidir.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const captchaPayload = requireCaptcha ? { captcha } : {};
      if (confirming) {
        const offer = await confirmarOferta(token);
        setSuccess(`Tu café ya está publicado. La oferta estará disponible hasta el ${date.format(new Date(offer.vence_en))}.`);
      } else if (accepting) {
        await aceptarInvitacion({ ...fields, token, ...captchaPayload });
        setSuccess(`Tu cuenta de caficultor está activa y quedó vinculada a ${invitation.razon_social}.`);
      } else {
        await enviarOferta({
          ...fields,
          precio_kg_cop: price,
          ...(unidad_precio === 'carga' && { precio_carga_cop: Number(precio_esperado_cop) }),
          imagenes_almacenamiento: photos,
          acepta_condiciones: fields.acepta_condiciones === 'on',
          condiciones_version: CONDITIONS_VERSION,
          ...captchaPayload,
        });
        setSuccess('Revisa tu correo. Abre el enlace de confirmación en las próximas 24 horas para publicar tu oferta.');
      }
    } catch (failure) {
      setError(getErrorMessage(failure));
      setCaptcha('');
      setCaptchaKey((key) => key + 1);
    } finally {
      setBusy(false);
    }
  }

  const linkError = (accepting || confirming) && !validToken ? 'El enlace está incompleto. Abre el enlace que recibiste por correo.' : invitationError;
  return (
    <section className="mx-auto max-w-3xl px-4 pb-16 pt-28 sm:px-6">
      <div className="space-y-6 rounded-2xl border border-surface-200 bg-white p-5 shadow-sm sm:p-8">
        <div>
          <h1 className="text-3xl font-bold text-surface-900">{accepting ? 'Invitación de una empresa' : confirming ? 'Confirma tu oferta de café' : 'Publica tu oferta de café'}</h1>
          {!accepting && !confirming && <p className="mt-2 text-surface-600">Presenta tu café a las empresas exportadoras de ConexCoffee. Puedes publicar sin crear una cuenta.</p>}
        </div>
        {success ? (
          <div className="space-y-3">
            <p role="status" className="rounded-lg bg-surface-50 p-4">{success}</p>
            {accepting && <Link to="/login" className="font-semibold text-brand-terracota underline">Iniciar sesión</Link>}
          </div>
        ) : linkError ? <p role="alert" className="text-danger-700">{linkError}</p>
          : accepting && !invitation ? <p role="status">Cargando invitación…</p> : (
            <form onSubmit={submit} className="space-y-5" aria-busy={busy}>
              {accepting ? (
                <>
                  <div className="rounded-lg bg-surface-50 p-4 text-sm text-surface-700">
                    <p><strong>{invitation.razon_social}</strong> quiere vincularte a su empresa por tu oferta de café {invitation.variedad}.</p>
                    <p className="mt-1">{invitation.cantidad_sacos} sacos · {Number(invitation.peso_total_kg)} kg · {currency.format(invitation.precio_kg_cop)} por kg</p>
                    <p className="mt-1">La invitación vence el {date.format(new Date(invitation.invitacion_vence_en))}.</p>
                  </div>
                  <AccountFields />
                </>
              ) : confirming ? <p>Confirma que quieres mostrar tu oferta a las empresas exportadoras durante 15 días.</p> : <OfferFields photos={photos} onPhotoChange={selectPhoto} disabled={busy || readingPhoto} />}
              {requireCaptcha && <Captcha key={captchaKey} onVerify={setCaptcha} onExpire={() => setCaptcha('')} onError={() => setCaptcha('')} />}
              {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
              {readingPhoto && <p role="status" className="text-sm text-surface-500">Preparando imagen…</p>}
              <Button type="submit" loading={busy} disabled={readingPhoto || (requireCaptcha && !captcha)}>
                {accepting ? 'Aceptar invitación y crear mi cuenta' : confirming ? 'Confirmar y publicar' : 'Enviar oferta para confirmar'}
              </Button>
            </form>
          )}
        {!accepting && <ReenviarConfirmacionOferta />}
      </div>
    </section>
  );
}
