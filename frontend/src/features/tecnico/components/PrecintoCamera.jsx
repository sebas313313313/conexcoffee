import { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';

// Usa el lector ya instalado para incluir navegadores sin BarcodeDetector.
export default function PrecintoCamera({ title, onDetected, onClose }) {
  const readerId = `precinto-${useId().replace(/[^a-z0-9]/gi, '')}`;
  const callbacks = useRef({ onDetected, onClose });
  useEffect(() => { callbacks.current = { onDetected, onClose }; }, [onDetected, onClose]);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('Iniciando cámara…');
  useEffect(() => {
    let disposed = false, scanner, processing = false;
    const starting = (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('camera');
        const { Html5Qrcode } = await import('html5-qrcode');
        if (disposed) return;
        scanner = new Html5Qrcode(readerId, { verbose: false });
        await scanner.start({ facingMode: 'environment' }, { fps: 8, aspectRatio: 1 }, async value => {
          if (disposed || processing) return;
          processing = true;
          try { await callbacks.current.onDetected(value); }
          catch { if (!disposed) setError('No se pudo validar este precinto. Revisa el aviso e intenta con otro QR.'); }
          finally { processing = false; }
        }, () => undefined);
        if (!disposed) setStatus('Apunta al QR externo del precinto.');
      } catch {
        if (!disposed) { setStatus(''); setError('No se pudo abrir la cámara. Permite su uso en el navegador y abre la página mediante HTTPS o localhost. También puedes pegar el QR o serial.'); }
      }
    })();
    return () => {
      disposed = true;
      void starting.finally(async () => {
        try { if (scanner?.isScanning) await scanner.stop(); } catch { /* La cámara ya fue cerrada. */ }
        try { scanner?.clear(); } catch { /* El lector ya fue desmontado. */ }
      });
    };
  }, [readerId]);
  return <section aria-label={title} className="space-y-2 rounded-xl border border-surface-200 bg-white p-3">
    <div className="flex items-center justify-between gap-3"><strong className="text-sm">{title}</strong>
      <button type="button" onClick={onClose} aria-label="Cerrar cámara" className="rounded-lg p-2 hover:bg-surface-100"><X className="h-4 w-4" /></button></div>
    <div id={readerId} className="mx-auto w-full max-w-sm overflow-hidden rounded-lg" />
    {status && <p role="status" className="text-xs text-surface-600">{status}</p>}
    {error && <p role="alert" className="text-xs text-danger-700">{error}</p>}
  </section>;
}
