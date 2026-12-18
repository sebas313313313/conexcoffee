import { ModalBase } from '@/components/modals';

export function DatosOferta({ fields }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl border border-surface-200 bg-surface-50 p-4 sm:grid-cols-3">
      {fields.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs font-medium text-surface-600">{label}</dt>
          <dd className="mt-0.5 wrap-break-word text-sm font-semibold text-surface-900">{value ?? 'Sin información'}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function DetalleOfertaLibreModal({ isOpen, onClose, subtitle, fields, photos = [], photoLabels = [], children }) {
  return (
    <ModalBase isOpen={isOpen} onClose={onClose} size="2xl" title="Detalle de la oferta libre">
      <div className="space-y-4">
        <h3 className="text-lg font-bold text-surface-900">{subtitle}</h3>
        <DatosOferta fields={fields} />
        {photos.length > 0 && (
          <section aria-label="Fotos de la oferta">
            <h4 className="mb-2 text-sm font-semibold text-surface-900">Fotos de la oferta</h4>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {photos.map((url, index) => {
                const label = photoLabels[index] ?? `Foto ${index + 1}`;
                return (
                  <a key={url} href={url} target="_blank" rel="noopener noreferrer" aria-label={`Ampliar ${label.toLowerCase()}`} className="overflow-hidden rounded-xl border border-surface-200 focus-visible:outline-brand-terracota">
                    <img src={url} alt={label} loading="lazy" className="aspect-4/3 w-full object-cover" />
                    <span className="block px-2.5 py-2 text-xs font-medium text-surface-700">{label}</span>
                  </a>
                );
              })}
            </div>
          </section>
        )}
        <div className="flex flex-wrap justify-end gap-2 border-t border-surface-200 pt-4">{children}</div>
      </div>
    </ModalBase>
  );
}
