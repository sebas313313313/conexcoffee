import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { ModalBase } from '@/components/modals';
import { Button, Input } from '@/components/ui';
import { enlaceWhatsApp, mensajeAccesoProductor } from '../lib/accesoWhatsApp';

export default function AccesoProductorWhatsApp({ acceso, onClose }) {
  const [telefono, setTelefono] = useState(acceso.telefono || '');
  const [error, setError] = useState('');
  const mensaje = mensajeAccesoProductor({ ...acceso, loginUrl: new URL('/login', window.location.origin).href });
  const compartir = () => {
    try {
      const url = enlaceWhatsApp(telefono, mensaje);
      window.open(url, '_blank', 'noopener,noreferrer');
      setError('');
    } catch (err) { setError(err.message); }
  };
  return <ModalBase isOpen onClose={onClose} size="lg" title="Cuenta creada: compartir acceso">
    <div className="space-y-4">
      <p className="text-sm text-surface-700">La cuenta de {acceso.nombre} ya está vinculada a tu empresa. Abre tu WhatsApp personal, revisa el mensaje y pulsa enviar.</p>
      <Input id="whatsapp-acceso-productor" label="WhatsApp del productor" type="tel" autoComplete="tel" value={telefono}
        onChange={event => { setTelefono(event.target.value); setError(''); }} aria-describedby="whatsapp-acceso-ayuda" />
      <p id="whatsapp-acceso-ayuda" className="text-xs text-surface-600">Celular de Colombia de 10 dígitos o número internacional con código del país.</p>
      <label htmlFor="mensaje-acceso-productor" className="block text-sm font-semibold text-surface-700">Mensaje para el productor</label>
      <textarea id="mensaje-acceso-productor" readOnly value={mensaje} rows={10} className="w-full resize-y rounded-xl border border-surface-200 p-3 text-sm" />
      {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
      <p className="text-xs text-surface-600">Comparte los datos antes de cerrar esta ventana. La contraseña no se podrá consultar después.</p>
      <div className="flex flex-wrap justify-end gap-2 border-t border-surface-200 pt-4">
        <Button size="sm" variant="ghost" onClick={onClose}>Cerrar</Button>
        <Button size="sm" onClick={compartir}><MessageCircle className="h-4 w-4" />Compartir acceso por WhatsApp</Button>
      </div>
    </div>
  </ModalBase>;
}
