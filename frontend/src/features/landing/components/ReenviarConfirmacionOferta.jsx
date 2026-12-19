import { useState } from 'react';
import { Button, Captcha, Input } from '@/components/ui';
import { useOfertasExternas } from '@/hooks/useOfertasExternas';
import { getErrorMessage } from '@/lib/httpErrors.js';

export default function ReenviarConfirmacionOferta() {
  const { reenviarConfirmacion } = useOfertasExternas();
  const [email, setEmail] = useState('');
  const [captcha, setCaptcha] = useState('');
  const [captchaKey, setCaptchaKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const requireCaptcha = import.meta.env.PROD;
  const submit = async event => {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await reenviarConfirmacion({ correo_electronico: email.trim(), ...(requireCaptcha ? { captcha } : {}) });
      setNotice(result.mensaje);
    } catch (failure) { setError(getErrorMessage(failure)); }
    finally { setBusy(false); setCaptcha(''); setCaptchaKey(value => value + 1); }
  };
  return <details className="rounded-xl border border-surface-200 p-4">
    <summary className="cursor-pointer text-sm font-semibold text-brand-terracota">¿Perdiste el correo o venció el enlace? Reenviar confirmación</summary>
    <form onSubmit={submit} className="mt-4 space-y-3" aria-busy={busy}>
      <p className="text-sm text-surface-600">Escribe el correo con el que enviaste tu oferta. Recuperaremos la solicitud pendiente más reciente, conservando sus datos y fotos.</p>
      <Input label="Correo de la oferta" type="email" autoComplete="email" required maxLength={150} value={email} onChange={event => setEmail(event.target.value)} disabled={busy} />
      {requireCaptcha && <Captcha key={captchaKey} onVerify={setCaptcha} onExpire={() => setCaptcha('')} onError={() => setCaptcha('')} />}
      {notice && <p role="status" className="text-sm text-surface-700">{notice} Utiliza siempre el último enlace recibido.</p>}
      {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
      <Button type="submit" loading={busy} disabled={requireCaptcha && !captcha}>Reenviar confirmación</Button>
    </form>
  </details>;
}
