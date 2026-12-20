import { useState } from 'react';
import { Button, Input } from '@/components/ui';
import { useOfertasExternas } from '@/hooks/useOfertasExternas';
import { getErrorMessage } from '@/lib/httpErrors.js';

export default function ReenviarConfirmacionOferta() {
  const { reenviarConfirmacion } = useOfertasExternas();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const submit = async event => {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await reenviarConfirmacion({ correo_electronico: email.trim() });
      setNotice(result.mensaje);
    } catch (failure) { setError(getErrorMessage(failure)); }
    finally { setBusy(false); }
  };
  return <details className="rounded-xl border border-surface-200 p-4">
    <summary className="cursor-pointer text-sm font-semibold text-brand-terracota">¿Perdiste el correo o venció el enlace? Reenviar confirmación</summary>
    <form onSubmit={submit} className="mt-4 space-y-3" aria-busy={busy}>
      <p className="text-sm text-surface-600">Escribe el correo con el que enviaste tu oferta. Recuperaremos la solicitud pendiente más reciente, conservando sus datos y fotos.</p>
      <Input label="Correo de la oferta" type="email" autoComplete="email" required maxLength={150} value={email} onChange={event => setEmail(event.target.value)} disabled={busy} />
      {notice && <p role="status" className="text-sm text-surface-700">{notice} Utiliza siempre el último enlace recibido.</p>}
      {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
      <Button type="submit" loading={busy}>Reenviar confirmación</Button>
    </form>
  </details>;
}
