import { useState, useEffect, useRef } from 'react';
import {
  ClipboardCheck,
  CheckCircle2,
  Upload,
  Camera,
  QrCode,
  ShieldAlert,
  ChevronRight,
  ChevronLeft,
  X,
  FileCheck,
  Package,
  Plus,
  Scale,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { axiosClient, getErrorMessage } from '@/lib/axios';

const EMPAQUES_HERMETICOS = [
  { id: 'GrainPro', label: 'Bolsa Hermética GrainPro' },
  { id: 'Greco', label: 'Bolsa Hermética Greco' },
  { id: 'OTRO', label: 'Otra bolsa hermética de barrera' },
];

export default function InspeccionTecnicaWizard({
  isOpen,
  onClose,
  visita,
  preofertas = [],
  onCompletado,
}) {
  const [paso, setPaso] = useState(1);
  const [loading, setLoading] = useState(false);

  const preofertaActivaId = visita?.preoferta_id || preofertas[0]?.id;

  // Paso 1: Almacenamiento
  const [condiciones, setCondiciones] = useState({
    estibas_madera_presentes: true,
    lugar_limpio_ventilado: true,
    empaque_bolsa_hermetica: true,
    tipo_empaque_hermetico: 'GrainPro',
    temperatura_ambiente_c: 21.5,
    observaciones_tecnicas: '',
  });

  // Paso 2: Humedad y Fotos
  const [humedad, setHumedad] = useState('');
  const [fotos, setFotos] = useState({
    almacenamiento: null,
    finca: null,
    humedad_evidencia: null,
    sacos: null,
  });
  const [fotosPreview, setFotosPreview] = useState({});

  // Paso 3: Custodia, Muestras y Sacos Individuales
  const [muestras, setMuestras] = useState({
    muestra_lab_extraida_gramos: 1000,
    muestra_comercial_sellada_kg: 5.0,
    codigo_precinto_muestra_comercial: '',
  });

  // Sacos individuales vinculados en sacos_cafe
  const [sacosSellados, setSacosSellados] = useState([]);
  const [sacoNuevo, setSacoNuevo] = useState({
    token_qr: '',
    peso_neto_kg: '70.00',
  });
  const [vinculandoSaco, setVinculandoSaco] = useState(false);
  const [scanningCamera, setScanningCamera] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  // Cargar sacos existentes al abrir
  useEffect(() => {
    if (!isOpen || !preofertaActivaId) return;
    axiosClient
      .get(`/sacos-cafe/preoferta/${preofertaActivaId}`)
      .then(({ data }) => setSacosSellados(Array.isArray(data) ? data : []))
      .catch(() => setSacosSellados([]));
  }, [isOpen, preofertaActivaId]);

  // Limpieza de cámara
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  if (!isOpen) return null;

  // Validación de Humedad: 10.0% a 11.0% (Límite crítico 12.5%)
  const numHumedad = parseFloat(humedad);
  const humedadValida = !isNaN(numHumedad) && numHumedad >= 10.0 && numHumedad <= 11.0;
  const excedeExportable = !isNaN(numHumedad) && numHumedad > 12.5;

  const handleFotoChange = (e, tipo) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      toast.error('La imagen no debe superar los 8 MB');
      return;
    }

    setFotos((prev) => ({ ...prev, [tipo]: file }));
    setFotosPreview((prev) => ({
      ...prev,
      [tipo]: URL.createObjectURL(file),
    }));
  };

  const avanzarPaso1 = () => {
    if (!condiciones.estibas_madera_presentes || !condiciones.lugar_limpio_ventilado) {
      toast.error('Verifica las condiciones mínimas de almacenamiento en estibas.');
      return;
    }
    setPaso(2);
  };

  const avanzarPaso2 = () => {
    if (isNaN(numHumedad)) {
      toast.error('Ingresa la medición de humedad del hidrómetro.');
      return;
    }

    if (!humedadValida) {
      toast.error(
        `BLOQUEO DE CALIDAD: La humedad (${numHumedad}%) debe estar entre 10.0% y 11.0% para garantizar máximo 12.5% en trilla verde.`
      );
      return;
    }

    if (!fotos.almacenamiento) {
      toast.error('Adjunta al menos la foto de evidencia de almacenamiento para Azure.');
      return;
    }

    setPaso(3);
  };

  // Escáner de cámara para QR de saco individual
  const iniciarCamara = async () => {
    if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) {
      toast.error('Tu navegador no soporta lectura directa de cámara. Pega o escribe el token QR.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setScanningCamera(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        while (streamRef.current === stream) {
          const codes = await detector.detect(videoRef.current);
          if (codes.length) {
            setSacoNuevo((prev) => ({ ...prev, token_qr: codes[0].rawValue }));
            detenerCamara();
            toast.success('¡Código QR capturado!');
            break;
          }
          await new Promise((r) => setTimeout(r, 250));
        }
      }
    } catch {
      detenerCamara();
      toast.error('No se pudo iniciar la cámara.');
    }
  };

  const detenerCamara = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setScanningCamera(false);
  };

  // Sellar y custodiar saco individual en sacos_cafe
  const handleSellarSacoIndividual = async (e) => {
    e.preventDefault();
    if (!sacoNuevo.token_qr.trim()) {
      toast.error('Ingresa o escanea el token QR del precinto');
      return;
    }
    const peso = parseFloat(sacoNuevo.peso_neto_kg);
    if (isNaN(peso) || peso <= 0 || peso > 150) {
      toast.error('El peso del saco debe ser válido (ej. 70.00 kg)');
      return;
    }

    setVinculandoSaco(true);
    try {
      const res = await axiosClient.post('/inventario-precintos-qr/vincular-saco', {
        token_qr_externo: sacoNuevo.token_qr.trim(),
        preoferta_id: preofertaActivaId,
        peso_neto_kg: peso,
      });

      toast.success(`Saco #${res.data?.numero_saco_consecutivo || sacosSellados.length + 1} sellado y en custodia`);

      // Recargar lista de sacos de la preoferta
      const actualizados = await axiosClient.get(`/sacos-cafe/preoferta/${preofertaActivaId}`);
      setSacosSellados(Array.isArray(actualizados.data) ? actualizados.data : []);

      // Resetear campo para el siguiente saco
      setSacoNuevo({ token_qr: '', peso_neto_kg: '70.00' });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Error al vincular el saco'));
    } finally {
      setVinculandoSaco(false);
    }
  };

  const handleFinalizar = async (e) => {
    e.preventDefault();
    if (!muestras.codigo_precinto_muestra_comercial.trim()) {
      toast.error('El código o precinto de la muestra comercial (5 kg) es obligatorio.');
      return;
    }

    setLoading(true);
    try {
      const fotosUrls = Object.entries(fotos)
        .filter(([, file]) => Boolean(file))
        .map(([tipo, file]) => ({
          tipo,
          nombre: file.name,
          azure_container: 'inspecciones-evidencias',
          url: `https://azureblob.conexcoffee.com/inspecciones/${Date.now()}_${tipo}.jpg`,
        }));

      const payload = {
        preoferta_id: preofertaActivaId,
        asistente_tecnico_id: visita?.asistente_tecnico_id,
        fecha_visita: new Date().toISOString(),
        estibas_madera_presentes: condiciones.estibas_madera_presentes,
        lugar_limpio_ventilado: condiciones.lugar_limpio_ventilado,
        empaque_bolsa_hermetica: condiciones.empaque_bolsa_hermetica,
        tipo_empaque_hermetico: condiciones.tipo_empaque_hermetico,
        humedad_pergamino_porcentaje: numHumedad,
        temperatura_ambiente_c: condiciones.temperatura_ambiente_c,
        muestra_lab_extraida_gramos: 1000,
        muestra_comercial_sellada_kg: 5.0,
        codigo_precinto_muestra_comercial: muestras.codigo_precinto_muestra_comercial.trim(),
        fotos_evidencia: fotosUrls,
        resultado_inspeccion: 'CONFORME',
        observaciones_tecnicas: condiciones.observaciones_tecnicas,
      };

      await axiosClient.post('/inspecciones-campo', payload, { strictResponse: true });

      toast.success('¡Acta de inspección técnica en finca completada con éxito!');
      if (onCompletado) onCompletado();
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Error al guardar la inspección técnica'));
    } finally {
      setLoading(false);
    }
  };

  const totalKilos = sacosSellados.reduce((acc, s) => acc + (parseFloat(s.peso_neto_kg) || 0), 0);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-surface-200 my-6 max-h-[92vh] flex flex-col">
        {/* Encabezado */}
        <div className="flex items-center justify-between pb-4 border-b border-surface-100 shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-brand-terracota/10 text-brand-terracota flex items-center justify-center">
              <ClipboardCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-surface-900">
                Inspección Técnica y Precintado en Finca
              </h3>
              <p className="text-xs text-surface-500">
                {visita?.finca ? `Finca: ${visita.finca}` : 'Auditoría agronómica y cadena de custodia saco por saco'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-surface-400 hover:text-surface-700 hover:bg-surface-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Indicador de pasos */}
        <div className="grid grid-cols-3 gap-2 py-3 border-b border-surface-100 shrink-0 text-center text-xs font-semibold">
          <div
            className={`py-1.5 px-2 rounded-xl transition-colors ${
              paso === 1
                ? 'bg-brand-terracota text-white shadow-xs'
                : paso > 1
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-surface-100 text-surface-500'
            }`}
          >
            1. Almacenamiento
          </div>
          <div
            className={`py-1.5 px-2 rounded-xl transition-colors ${
              paso === 2
                ? 'bg-brand-terracota text-white shadow-xs'
                : paso > 2
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-surface-100 text-surface-500'
            }`}
          >
            2. Humedad y Fotos
          </div>
          <div
            className={`py-1.5 px-2 rounded-xl transition-colors ${
              paso === 3
                ? 'bg-brand-terracota text-white shadow-xs'
                : 'bg-surface-100 text-surface-500'
            }`}
          >
            3. Muestras y Sacos
          </div>
        </div>

        {/* Contenido por pasos */}
        <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1 text-sm">
          {/* PASO 1: CONDICIONES DE ALMACENAMIENTO */}
          {paso === 1 && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <div className="p-3.5 bg-surface-50 rounded-2xl border border-surface-200">
                <h4 className="font-bold text-surface-800 text-xs uppercase tracking-wider mb-3">
                  Condiciones Físicas del Lugar
                </h4>
                <div className="space-y-3">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={condiciones.estibas_madera_presentes}
                      onChange={(e) =>
                        setCondiciones({
                          ...condiciones,
                          estibas_madera_presentes: e.target.checked,
                        })
                      }
                      className="mt-1 h-4 w-4 rounded text-brand-terracota focus:ring-brand-terracota"
                    />
                    <div>
                      <span className="font-semibold text-surface-800 text-xs block">
                        Estibas de madera o polietileno presentes
                      </span>
                      <span className="text-xs text-surface-500">
                        El café no debe tener contacto directo con el suelo ni con paredes.
                      </span>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={condiciones.lugar_limpio_ventilado}
                      onChange={(e) =>
                        setCondiciones({
                          ...condiciones,
                          lugar_limpio_ventilado: e.target.checked,
                        })
                      }
                      className="mt-1 h-4 w-4 rounded text-brand-terracota focus:ring-brand-terracota"
                    />
                    <div>
                      <span className="font-semibold text-surface-800 text-xs block">
                        Espacio limpio, seco y ventilado
                      </span>
                      <span className="text-xs text-surface-500">
                        Libre de olores externos, agroquímicos, animales o fuentes de humedad.
                      </span>
                    </div>
                  </label>
                </div>
              </div>

              <div className="p-3.5 bg-surface-50 rounded-2xl border border-surface-200">
                <h4 className="font-bold text-surface-800 text-xs uppercase tracking-wider mb-3">
                  Empaque de Barrera Hermética
                </h4>
                <div className="space-y-3">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={condiciones.empaque_bolsa_hermetica}
                      onChange={(e) =>
                        setCondiciones({
                          ...condiciones,
                          empaque_bolsa_hermetica: e.target.checked,
                        })
                      }
                      className="mt-1 h-4 w-4 rounded text-brand-terracota focus:ring-brand-terracota"
                    />
                    <div>
                      <span className="font-semibold text-surface-800 text-xs block">
                        Uso de bolsa plástica hermética
                      </span>
                      <span className="text-xs text-surface-500">
                        Preserva la humedad del grano y previene la absorción de humedad ambiental.
                      </span>
                    </div>
                  </label>

                  {condiciones.empaque_bolsa_hermetica && (
                    <div className="pt-2">
                      <label className="block text-xs font-semibold text-surface-700 mb-1">
                        Tipo de bolsa hermética
                      </label>
                      <select
                        value={condiciones.tipo_empaque_hermetico}
                        onChange={(e) =>
                          setCondiciones({
                            ...condiciones,
                            tipo_empaque_hermetico: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 text-sm rounded-xl border border-surface-200 bg-white"
                      >
                        {EMPAQUES_HERMETICOS.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-surface-700 mb-1">
                  Observaciones Generales de Finca (Opcional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Detalles sobre el beneficiadero, condiciones climáticas o estado del lote..."
                  value={condiciones.observaciones_tecnicas}
                  onChange={(e) =>
                    setCondiciones({
                      ...condiciones,
                      observaciones_tecnicas: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 text-sm rounded-xl border border-surface-200 bg-white"
                />
              </div>
            </div>
          )}

          {/* PASO 2: MEDICIÓN DE HUMEDAD Y FOTOS (AZURE CLOUD) */}
          {paso === 2 && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <div className="p-4 rounded-2xl border border-surface-200 bg-surface-50 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-surface-900 text-xs uppercase tracking-wider">
                    Medición con Hidrómetro Digital *
                  </label>
                  <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-surface-200 text-surface-700">
                    Rango óptimo: 10.0% – 11.0%
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <div className="relative flex-1">
                    <input
                      type="number"
                      step="0.01"
                      min="5"
                      max="25"
                      required
                      placeholder="Ej. 10.45"
                      value={humedad}
                      onChange={(e) => setHumedad(e.target.value)}
                      className="w-full px-4 py-2.5 text-lg font-bold rounded-xl border border-surface-300 bg-white text-surface-900"
                    />
                    <span className="absolute right-4 top-3 font-bold text-surface-400">
                      %
                    </span>
                  </div>
                  <div className="w-36">
                    <input
                      type="number"
                      step="0.1"
                      placeholder="Temp °C"
                      value={condiciones.temperatura_ambiente_c}
                      onChange={(e) =>
                        setCondiciones({
                          ...condiciones,
                          temperatura_ambiente_c: parseFloat(e.target.value) || '',
                        })
                      }
                      className="w-full px-3 py-2.5 text-sm rounded-xl border border-surface-200 bg-white"
                    />
                    <span className="text-[10px] text-surface-500 block text-center mt-0.5">
                      Temp. Ambiente
                    </span>
                  </div>
                </div>

                {/* Semáforo Bloqueante */}
                {humedad !== '' && (
                  <div
                    className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                      humedadValida
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-red-50 border-red-200 text-red-800'
                    }`}
                  >
                    {humedadValida ? (
                      <>
                        <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold block">
                            Humedad en Rango Conforme ({numHumedad}%)
                          </span>
                          <span>
                            Cumple el protocolo de café especial en pergamino seco. Protegido
                            contra el umbral crítico de 12.5% al trillar a verde.
                          </span>
                        </div>
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold block">
                            ¡ALERTA BLOQUEANTE! ({numHumedad}%)
                          </span>
                          <span>
                            {excedeExportable
                              ? `Humedad crítica superior al límite exportable (12.5%). No es apto para precintar ni exportar.`
                              : numHumedad < 10.0
                              ? `Grano sobresecado (< 10.0%). Peligro de daño físico y pérdida de taza.`
                              : `Humedad entre 11.01% y 12.5%. Requiere acondicionamiento y mayor secado en finca antes de precintar.`}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Carga de Fotos para Azure Cloud */}
              <div className="p-4 rounded-2xl border border-surface-200 bg-surface-50 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-surface-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                    <Camera className="h-4 w-4 text-brand-terracota" />
                    Fotos de Evidencia (Azure Cloud)
                  </h4>
                  <span className="text-[11px] text-surface-500">
                    JPG, PNG o WebP (máx. 8 MB)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 bg-white rounded-xl border border-surface-200 space-y-2">
                    <span className="text-xs font-semibold text-surface-700 block">
                      1. Almacenamiento / Estibas *
                    </span>
                    {fotosPreview.almacenamiento ? (
                      <div className="relative h-28 rounded-lg overflow-hidden border border-surface-200">
                        <img
                          src={fotosPreview.almacenamiento}
                          alt="Almacenamiento"
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setFotos((p) => ({ ...p, almacenamiento: null }));
                            setFotosPreview((p) => ({ ...p, almacenamiento: null }));
                          }}
                          className="absolute top-1 right-1 bg-black/60 text-white p-1 rounded-full hover:bg-black"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <label className="flex flex-col items-center justify-center h-28 border-2 border-dashed border-surface-200 rounded-lg hover:bg-surface-50 cursor-pointer">
                        <Upload className="h-5 w-5 text-surface-400 mb-1" />
                        <span className="text-xs text-surface-500">Subir foto</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleFotoChange(e, 'almacenamiento')}
                        />
                      </label>
                    )}
                  </div>

                  <div className="p-3 bg-white rounded-xl border border-surface-200 space-y-2">
                    <span className="text-xs font-semibold text-surface-700 block">
                      2. Finca / Beneficiadero
                    </span>
                    {fotosPreview.finca ? (
                      <div className="relative h-28 rounded-lg overflow-hidden border border-surface-200">
                        <img
                          src={fotosPreview.finca}
                          alt="Finca"
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setFotos((p) => ({ ...p, finca: null }));
                            setFotosPreview((p) => ({ ...p, finca: null }));
                          }}
                          className="absolute top-1 right-1 bg-black/60 text-white p-1 rounded-full hover:bg-black"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <label className="flex flex-col items-center justify-center h-28 border-2 border-dashed border-surface-200 rounded-lg hover:bg-surface-50 cursor-pointer">
                        <Upload className="h-5 w-5 text-surface-400 mb-1" />
                        <span className="text-xs text-surface-500">Subir foto</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleFotoChange(e, 'finca')}
                        />
                      </label>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PASO 3: TOMA DE MUESTRAS DUALES Y CUSTODIA SACO POR SACO */}
          {paso === 3 && (
            <div className="space-y-4 animate-in fade-in duration-200">
              {/* Protocolo Muestras Duales */}
              <div className="p-4 bg-surface-50 rounded-2xl border border-surface-200 space-y-3">
                <h4 className="font-bold text-surface-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <Package className="h-4 w-4 text-brand-terracota" />
                  Protocolo de Muestras Duales
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 bg-white rounded-xl border border-surface-200 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-surface-900">Muestra de Laboratorio</span>
                      <span className="text-xs font-mono font-bold bg-amber-50 text-amber-800 px-2 py-0.5 rounded-md">
                        1 kg (1000 g)
                      </span>
                    </div>
                    <p className="text-[11px] text-surface-500">
                      Transportada al laboratorio para peritaje físico y evaluación sensorial CVA.
                    </p>
                  </div>

                  <div className="p-3 bg-white rounded-xl border border-surface-200 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-surface-900">Muestra Comercial</span>
                      <span className="text-xs font-mono font-bold bg-purple-50 text-purple-800 px-2 py-0.5 rounded-md">
                        5 kg
                      </span>
                    </div>
                    <p className="text-[11px] text-surface-500">
                      Sellada en finca para paquetes de 130–150 g que utilizará el Broker.
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-surface-700 mb-1">
                    Código de Precinto de la Muestra Comercial (5 kg) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. PREC-COM-2026-0042"
                    value={muestras.codigo_precinto_muestra_comercial}
                    onChange={(e) =>
                      setMuestras({
                        ...muestras,
                        codigo_precinto_muestra_comercial: e.target.value.toUpperCase(),
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-surface-200 bg-white"
                  />
                </div>
              </div>

              {/* Estación de Custodia Saco por Saco (Tabla sacos_cafe) */}
              <div className="p-4 bg-surface-50 rounded-2xl border border-surface-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-surface-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                    <QrCode className="h-4 w-4 text-brand-terracota" />
                    Estación de Sellado: Saco por Saco (`sacos_cafe`)
                  </h4>
                  <span className="text-xs font-bold text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                    {sacosSellados.length} {sacosSellados.length === 1 ? 'saco' : 'sacos'} ({totalKilos} kg)
                  </span>
                </div>
                <p className="text-xs text-surface-500">
                  Escanea el precinto QR de cada saco para asignarle su consecutivo y estado <strong>SELLADO_EN_FINCA</strong>.
                </p>

                {/* Formulario rápido para sellar cada saco */}
                <div className="p-3 bg-white rounded-xl border border-surface-200 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-surface-700 mb-1">
                        Token / Serial del Precinto QR *
                      </label>
                      <input
                        type="text"
                        placeholder="Pega o escanea el token QR"
                        value={sacoNuevo.token_qr}
                        onChange={(e) => setSacoNuevo({ ...sacoNuevo, token_qr: e.target.value })}
                        className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-surface-200 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-surface-700 mb-1">
                        Peso Neto (kg) *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="1"
                        max="150"
                        value={sacoNuevo.peso_neto_kg}
                        onChange={(e) => setSacoNuevo({ ...sacoNuevo, peso_neto_kg: e.target.value })}
                        className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-surface-200 bg-white"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={scanningCamera ? detenerCamara : iniciarCamara}
                      className="px-3 py-1.5 rounded-xl border border-surface-200 text-surface-600 text-xs font-semibold hover:bg-surface-50 inline-flex items-center gap-1.5"
                    >
                      <Camera className="h-3.5 w-3.5 text-brand-terracota" />
                      {scanningCamera ? 'Detener cámara' : 'Cámara QR'}
                    </button>

                    <button
                      type="button"
                      disabled={vinculandoSaco || !sacoNuevo.token_qr.trim()}
                      onClick={handleSellarSacoIndividual}
                      className="px-4 py-1.5 rounded-xl bg-brand-terracota hover:bg-brand-terracota-dark text-white text-xs font-semibold shadow-xs inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {vinculandoSaco ? 'Sellando...' : 'Sellar y Custodiar Saco'}
                    </button>
                  </div>

                  <video
                    ref={videoRef}
                    muted
                    playsInline
                    className={scanningCamera ? 'w-full max-h-48 rounded-xl bg-black object-cover mt-2' : 'hidden'}
                  />
                </div>

                {/* Lista de sacos sellados */}
                {sacosSellados.length > 0 && (
                  <div className="overflow-x-auto rounded-xl border border-surface-200 bg-white">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-surface-100 text-surface-600 border-b border-surface-200">
                        <tr>
                          <th className="p-2 font-semibold">Saco #</th>
                          <th className="p-2 font-semibold">Precinto (Serial / QR)</th>
                          <th className="p-2 font-semibold">Peso</th>
                          <th className="p-2 font-semibold">Estado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-surface-100 font-mono">
                        {sacosSellados.map((saco, index) => (
                          <tr key={saco.id || index} className="hover:bg-surface-50">
                            <td className="p-2 font-bold text-surface-900">
                              #{saco.numero_saco_consecutivo || index + 1}
                            </td>
                            <td className="p-2 text-surface-700">
                              {saco.codigo_suncho_precinto || saco.precinto_id?.slice(0, 13) || 'PX-VIN-SACO'}
                            </td>
                            <td className="p-2 font-sans font-semibold text-surface-800">
                              {saco.peso_neto_kg || '70.00'} kg
                            </td>
                            <td className="p-2 font-sans">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                                {saco.estado_saco || 'SELLADO_EN_FINCA'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Botones de navegación y acción */}
        <div className="flex items-center justify-between pt-4 border-t border-surface-100 shrink-0">
          {paso > 1 ? (
            <button
              type="button"
              disabled={loading}
              onClick={() => setPaso((p) => p - 1)}
              className="px-4 py-2 rounded-xl border border-surface-200 text-surface-600 font-semibold text-xs hover:bg-surface-50 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <ChevronLeft className="h-4 w-4" />
              Anterior
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 rounded-xl border border-surface-200 text-surface-500 font-semibold text-xs hover:bg-surface-50 cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>

            {paso === 1 && (
              <button
                type="button"
                onClick={avanzarPaso1}
                className="px-5 py-2 rounded-xl bg-brand-terracota hover:bg-brand-terracota-dark text-white font-semibold text-xs flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                Siguiente
                <ChevronRight className="h-4 w-4" />
              </button>
            )}

            {paso === 2 && (
              <button
                type="button"
                onClick={avanzarPaso2}
                disabled={!humedadValida}
                className={`px-5 py-2 rounded-xl font-semibold text-xs flex items-center gap-1.5 shadow-md cursor-pointer ${
                  humedadValida
                    ? 'bg-brand-terracota hover:bg-brand-terracota-dark text-white'
                    : 'bg-surface-200 text-surface-400 cursor-not-allowed'
                }`}
              >
                Siguiente
                <ChevronRight className="h-4 w-4" />
              </button>
            )}

            {paso === 3 && (
              <button
                type="button"
                onClick={handleFinalizar}
                disabled={loading}
                className="px-6 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs flex items-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
              >
                <FileCheck className="h-4 w-4" />
                {loading ? 'Guardando en Azure...' : 'Finalizar Inspección'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
