import { areasFincaPayload } from '../lib/areasFinca';
import FincaMapa from '@/components/data-display/FincaMapa';
import { coordenadasPayload } from '@/lib/ubicacionFinca';
import { useState } from 'react';
import { Coffee, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { COLOMBIA_GEOGRAFIA } from '../../../lib/constants';
import FincaGaleriaFields from './FincaGaleriaFields';
import { getErrorMessage } from '@/lib/httpErrors.js';

function readCertificate(file) {
  if (!/\.pdf$/i.test(file.name) || file.name.length > 200 || file.size > 3 * 1024 * 1024) {
    throw new Error('Selecciona un archivo PDF de hasta 3 MB con un nombre de máximo 200 caracteres.');
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ nombre: file.name, base64: reader.result.split(',')[1] });
    reader.onerror = () => reject(new Error('No se pudo leer la certificación seleccionada.'));
    reader.readAsDataURL(file);
  });
}

export default function RegistrarFincaModal({ isOpen, onClose, onGuardar, empresaVinculada }) {
  const [gallery,setGallery]=useState({imagenes:[],foto_portada_url:null});
  const [reading,setReading]=useState(false);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [formData, setFormData] = useState({
    pais: 'Colombia',
    departamento: 'Huila',
    municipio: 'Pitalito',
    vereda: 'El Mirador',
    latitud: '',
    longitud: '',
    nombre: '',
    unidadArea: 'Hectáreas (ha)',
    areaTotal: '',
    areaOtrosCultivos: '',
    areaConservacion: '',
    altura: '',
  });

  if (!isOpen) return null;

  const departamentos = Object.keys(COLOMBIA_GEOGRAFIA);
  const municipiosDisponibles =
    COLOMBIA_GEOGRAFIA[formData.departamento]?.municipios || [];
  const veredasDisponibles =
    COLOMBIA_GEOGRAFIA[formData.departamento]?.veredas || [];

  const handleDepartamentoChange = (dep) => {
    const primerMuni = COLOMBIA_GEOGRAFIA[dep]?.municipios[0] || '';
    const primeraVereda = COLOMBIA_GEOGRAFIA[dep]?.veredas[0] || '';
    setFormData({
      ...formData,
      departamento: dep,
      municipio: primerMuni,
      vereda: primeraVereda,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if(reading || saving)return;
    if (!formData.nombre || !formData.areaTotal || !formData.altura) {
      toast.error('Complete los campos requeridos (*)');
      return;
    }

    let coordenadas, areas;
    try { coordenadas = coordenadasPayload(formData.latitud, formData.longitud); areas = areasFincaPayload(formData); }
    catch (error) { toast.error(error.message); return; }
    const details = new FormData(e.currentTarget);
    const certificate = details.get('certificacion_pdf');
    const nuevaFinca = {
      id: Date.now(),
      nombre: formData.nombre,
      pais: formData.pais,
      departamento: formData.departamento,
      municipio: formData.municipio,
      vereda: formData.vereda,
      ...coordenadas,
      ...gallery,
      unidadArea: formData.unidadArea,
      ...areas,
      altura: parseInt(formData.altura, 10) || 0,
      historia_familiar: details.get('historia_familiar')?.trim() || null,
    };

    setSaving(true);setError('');
    try {
      if (certificate?.name) nuevaFinca.certificacion_pdf = await readCertificate(certificate);
      await onGuardar(nuevaFinca);
      setGallery({ imagenes: [], foto_portada_url: null });
      onClose();
    }
    catch(failure){setError(getErrorMessage(failure));}
    finally{setSaving(false);}
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-2xl max-h-[90dvh] overflow-y-auto w-full p-6 shadow-2xl border border-stone-200 space-y-4 animate-in fade-in zoom-in-95">
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-amber-50 text-brand-terracota">
              <Coffee className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-bold text-stone-900 text-base">Registrar Finca</h3>
              <p className="text-xs text-stone-500">Parámetros geográficos y agronómicos del predio</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {if(!saving && !reading)onClose();}}
            className="text-stone-400 hover:text-stone-600 p-1 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* Sección Geografía */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold text-stone-700 mb-1">País *</label>
              <input
                type="text"
                disabled
                value={formData.pais}
                className="w-full px-3 py-2 bg-stone-100 border border-stone-200 rounded-xl text-stone-600 font-medium"
              />
            </div>
            <div>
              <label className="block font-semibold text-stone-700 mb-1">Departamento *</label>
              <select
                value={formData.departamento}
                onChange={(e) => handleDepartamentoChange(e.target.value)}
                className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-700/20"
              >
                {departamentos.map((dep) => (
                  <option key={dep} value={dep}>
                    {dep}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-stone-700 mb-1">Municipio *</label>
              <select
                value={formData.municipio}
                onChange={(e) =>
                  setFormData({ ...formData, municipio: e.target.value })
                }
                className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-700/20"
              >
                {municipiosDisponibles.map((muni) => (
                  <option key={muni} value={muni}>
                    {muni}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-stone-700 mb-1">Vereda *</label>
              <input
                type="text"
                required
                list="veredas-list"
                value={formData.vereda}
                onChange={(e) =>
                  setFormData({ ...formData, vereda: e.target.value })
                }
                placeholder="Ej. El Mirador"
                className="w-full px-3 py-2 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-700/20"
              />
              <datalist id="veredas-list">
                {veredasDisponibles.map((v) => (
                  <option key={v} value={v} />
                ))}
              </datalist>
            </div>
          </div>

          {/* Coordenadas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-stone-700 mb-1">Latitud</label>
              <input
                type="number"
                step="any"
                value={formData.latitud}
                onChange={(e) =>
                  setFormData({ ...formData, latitud: e.target.value })
                }
                placeholder="Ej. 1.8554"
                className="w-full px-3 py-2 border border-stone-200 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-amber-700/20"
              />
            </div>
            <div>
              <label className="block font-semibold text-stone-700 mb-1">Longitud</label>
              <input
                type="number"
                step="any"
                value={formData.longitud}
                onChange={(e) =>
                  setFormData({ ...formData, longitud: e.target.value })
                }
                placeholder="Ej. -76.0356"
                className="w-full px-3 py-2 border border-stone-200 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-amber-700/20"
              />
            </div>
          </div>

          <p className="text-xs text-surface-600">Copia la latitud y longitud de Google Maps, en ese orden y con punto decimal. Elige la entrada de la finca para facilitar la llegada del AT.</p>
          <FincaMapa lat={formData.latitud} lng={formData.longitud} nombre={formData.nombre || 'Finca'} />
          {/* Nombre de la Finca y Asociación */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-stone-700 mb-1">Nombre de la Finca *</label>
              <input
                type="text"
                required
                value={formData.nombre}
                onChange={(e) =>
                  setFormData({ ...formData, nombre: e.target.value })
                }
                placeholder="Ej. Finca La Esperanza"
                className="w-full px-3 py-2 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-700/20 font-medium"
              />
            </div>
            <div>
              <label className="block font-semibold text-stone-700 mb-1">
                Empresa vinculada
              </label>
              <input
                type="text"
                value={empresaVinculada?.nombre || 'Sin empresa vinculada'}
                readOnly
                className="w-full px-3 py-2 border border-surface-200 rounded-xl bg-surface-50 text-surface-700"
              />
              <p className="mt-1 text-surface-500">Se toma automáticamente de la vinculación de tu cuenta.</p>
            </div>
          </div>

          <FincaGaleriaFields value={gallery} onChange={setGallery} onBusy={setReading} disabled={saving} />
          {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
          <p className="text-xs text-surface-600">Registra el área total del terreno de la finca. La información de la siembra corresponde a sus lotes.</p>
          {/* Unidades y Áreas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold text-stone-700 mb-1">Unidad en Áreas *</label>
              <select
                value={formData.unidadArea}
                onChange={(e) =>
                  setFormData({ ...formData, unidadArea: e.target.value })
                }
                className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-700/20"
              >
                <option value="Hectáreas (ha)">Hectáreas (ha)</option>
                <option value="Metros cuadrados (m²)">Metros cuadrados (m²)</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-stone-700 mb-1">
                Área total de la finca *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={formData.areaTotal}
                onChange={(e) =>
                  setFormData({ ...formData, areaTotal: e.target.value })
                }
                placeholder="Ej. 4.5"
                className="w-full px-3 py-2 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-700/20 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-stone-700 mb-1">
                Área Otros Cultivos (numérico)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={formData.areaOtrosCultivos}
                onChange={(e) =>
                  setFormData({ ...formData, areaOtrosCultivos: e.target.value })
                }
                placeholder="Ej. 1.2"
                className="w-full px-3 py-2 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-700/20 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-stone-700 mb-1">
                Área de conservación ambiental
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={formData.areaConservacion}
                onChange={(e) =>
                  setFormData({ ...formData, areaConservacion: e.target.value })
                }
                placeholder="Ej. 1.8"
                className="w-full px-3 py-2 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-700/20 font-mono"
              />
            </div>
          </div>

          {/* Altura */}
          <div>
            <label className="block font-semibold text-stone-700 mb-1">
              Altura en msnm (numérico) *
            </label>
            <input
              type="number"
              min="0"
              max="3500"
              required
              value={formData.altura}
              onChange={(e) =>
                setFormData({ ...formData, altura: e.target.value })
              }
              placeholder="Ej. 1820"
              className="w-full px-3 py-2 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-700/20 font-mono"
            />
          </div>

          <fieldset className="space-y-3 rounded-xl border border-surface-200 p-4">
            <legend className="px-1 font-semibold text-surface-900">Historia y certificación</legend>
            <div>
              <label htmlFor="finca-historia" className="mb-1 block font-semibold text-surface-700">Historia breve de la finca</label>
              <textarea id="finca-historia" name="historia_familiar" rows={3} maxLength={1200} disabled={saving}
                placeholder="Cuenta cómo nació la finca, quién la cultiva o qué la distingue."
                className="w-full rounded-xl border border-surface-200 px-3 py-2 focus:border-brand-terracota focus:outline-none" />
            </div>
            <div>
              <label htmlFor="finca-certificacion" className="mb-1 block font-semibold text-surface-700">Certificación de la finca</label>
              <input id="finca-certificacion" name="certificacion_pdf" type="file" accept=".pdf,application/pdf" disabled={saving}
                aria-describedby="finca-certificacion-ayuda" className="block w-full text-surface-700 file:mr-2 file:cursor-pointer file:rounded-lg file:border-0 file:bg-surface-100 file:px-3 file:py-2" />
              <p id="finca-certificacion-ayuda" className="mt-1 text-surface-600">Opcional. Un archivo PDF de hasta 3 MB.</p>
            </div>
          </fieldset>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-stone-100">
            <button
              type="button"
              onClick={onClose}
              disabled={saving || reading}
              className="px-4 py-2 border border-stone-200 text-stone-600 rounded-xl hover:bg-stone-50 font-medium cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || reading}
              className="px-5 py-2 bg-brand-terracota hover:bg-brand-terracota-dark text-white font-bold rounded-xl shadow-xs cursor-pointer"
            >
              {saving?'Guardando…':reading?'Preparando imágenes…':'Guardar finca'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
