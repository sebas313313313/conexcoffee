import { useEffect, useState } from 'react';
import useAuthStore from '@/store/useAuthStore';
import ModalBase from '@/components/modals/ModalBase';
import { Button } from '@/components/ui';
import { Award, Send, AlertTriangle, FileText, Coffee, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import IntensityBar from './IntensityBar';
import RatingScale1to9 from './RatingScale1to9';
import TazasSelector from './TazasSelector';
import DescriptoresSelector from './DescriptoresSelector';
import RoastLevelBar from './RoastLevelBar';
import { SegmentedProgress } from '@/components/ui';
import { createGroups, groupComplete, updateGroup, confirmGroupPhase, groupScore, groupedDetail } from '../lib/groupedCupping';

// ─── Constantes ───────────────────────────────────────────────────────────────

const GUSTOS = [
  { id: 'salado', label: 'Salado' },
  { id: 'acido',  label: 'Ácido'  },
  { id: 'dulce',  label: 'Dulce'  },
  { id: 'amargo', label: 'Amargo' },
  { id: 'umami',  label: 'Umami'  },
];

const TEXTURAS = [
  { id: 'aspero',    label: 'Áspero'            },
  { id: 'suave',     label: 'Suave'             },
  { id: 'aceitoso',  label: 'Aceitoso'          },
  { id: 'seca_boca', label: 'Deja seca la boca' },
  { id: 'metalico',  label: 'Metálico'          },
];

const DEFECTOS = [
  { id: 'ninguno',  label: 'Sin defecto' },
  { id: 'mohoso',   label: 'Mohoso'      },
  { id: 'fenolico', label: 'Fenólico'    },
  { id: 'papa',     label: 'Papa'        },
];

// ─── Componentes auxiliares ───────────────────────────────────────────────────

/** Sub-sección dentro de una fase */
function SubSection({ label, children }) {
  return (
    <div className="space-y-2 py-3 border-b border-surface-100 last:border-b-0">
      {label && (
        <p className="text-xs font-semibold text-surface-700 mb-1">{label}</p>
      )}
      {children}
    </div>
  );
}

/** Pills de selección múltiple */
function Chips({ items, selected, onToggle }) {
  const selectedSet = new Set(selected);
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => {
        const isSelected = selectedSet.has(item.id);
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onToggle(item.id)}
            className={cn(
              'text-xs px-3 py-1.5 rounded-full font-semibold border transition-all cursor-pointer',
              isSelected
                ? 'bg-primary-600 text-white border-primary-600 shadow-2xs'
                : 'bg-white text-surface-600 border-surface-200 hover:border-primary-400 hover:text-primary-600'
            )}
          >
            {isSelected && <span className="mr-1 text-[10px]">✓</span>}
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

/** Campo de nota */
function NoteField({ value, onChange, placeholder = 'Añadir nota...' }) {
  return (
    <div className="pt-2">
      <label className="block text-[10px] uppercase tracking-widest font-semibold text-surface-400 mb-1.5">
        NOTE
      </label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full text-xs rounded-lg border border-surface-200 px-3 py-2 bg-surface-50 text-surface-800 placeholder-surface-300 focus:ring-2 focus:ring-primary-500 focus:outline-none focus:bg-white transition-colors"
      />
    </div>
  );
}

// ─── Componente principal ──────────────────────────────────────────────────────
const FASES = ["Evaluación descriptiva","Evaluación afectiva","Sabor y Sabor Residual (descriptiva)","Sabor y Sabor Residual (afectiva)","Acidez","Dulzor","Sensación en Boca","Impresión Global","Uniformidad y defectos","Resultado final"];

function leerBorrador(clave) {
  if (!clave) return null;
  try {
    const borrador = JSON.parse(sessionStorage.getItem(clave));
    return borrador?.version === 3 && borrador?.grupos?.length === 1
      && borrador.grupos.every((grupo) => grupo.respuestas && grupo.uniformidad && Array.isArray(grupo.confirmadas))
      && Number.isInteger(borrador.indiceGrupo) && borrador.indiceGrupo >= 0 && borrador.indiceGrupo < 1
      && Number.isInteger(borrador.fase) && borrador.fase >= 0 && borrador.fase <= 9 ? borrador : null;
  } catch {
    return null;
  }
}

export default function EvaluacionModal({ isOpen, onClose, evaluacion, onFinalizar }) {
  const usuarioId = useAuthStore((state) => state.user?.id);
  const clave = usuarioId && evaluacion?.id ? `catacion:borrador:v3:${usuarioId}:${evaluacion.id}` : null;
  const [borrador] = useState(() => leerBorrador(clave));
  const [enviando, setEnviando] = useState(false);
  const [fase, setFase] = useState(borrador?.fase ?? 0);
  const [indiceGrupo, setIndiceGrupo] = useState(borrador?.indiceGrupo ?? 0);
  const [grupos, setGrupos] = useState(() => borrador?.grupos ?? createGroups());
  const [errorGrupo, setErrorGrupo] = useState('');
  const grupo = grupos[indiceGrupo];
  const respuestas = grupo.respuestas;
  const { tazasNoUniformes, tazasDefectuosas, tipoDefecto } = grupo.uniformidad;
  const completas = grupos.every(groupComplete);

  const actualizar = (campo) => (valor) => {
    setGrupos((prev) => updateGroup(prev, indiceGrupo, fase, 'respuestas', campo, valor));
  };
  const actualizarUniformidad = (campo, valor) => {
    setErrorGrupo('');
    setGrupos((prev) => updateGroup(prev, indiceGrupo, 8, 'uniformidad', campo, valor));
  };
  const confirmarFaseGrupo = () => {
    if (fase === 8 && tazasDefectuosas.length > 0 && tipoDefecto === 'ninguno') {
      setErrorGrupo('Selecciona el tipo de defecto de las tazas marcadas en este grupo.');
      return;
    }
    setErrorGrupo('');
    const siguiente = confirmGroupPhase(grupos, indiceGrupo, fase);
    setGrupos(siguiente.grupos);
    setIndiceGrupo(siguiente.indiceGrupo);
    setFase(siguiente.fase);
  };
  const [notaFinal, setNotaFinal] = useState(borrador?.notaFinal ?? '');

  useEffect(() => {
    if (!isOpen || !clave || evaluacion?.estado === 'Completada') return;
    try {
      sessionStorage.setItem(clave, JSON.stringify({
        version: 3, fase, indiceGrupo, grupos, notaFinal,
      }));
    } catch {
      // El formulario sigue disponible si el navegador bloquea el almacenamiento.
    }
  }, [isOpen, clave, fase, indiceGrupo, grupos, notaFinal, evaluacion?.estado]);

  // ── Puntuación ───────────────────────────────────────────────────────────────
  const { puntuacionTotal, categoria } = (() => {
    const score = Math.round(grupos.reduce((total, item) => total + groupScore(item), 0) / grupos.length * 100) / 100;
    let cat = { label: 'Bajo Estándar SCA',    color: 'text-red-700 bg-red-50 border-red-200'             };
    if      (score >= 90) cat = { label: 'Especial Excepcional', color: 'text-accent-800 bg-accent-100 border-accent-300' };
    else if (score >= 85) cat = { label: 'Especial Excelente',   color: 'text-primary-800 bg-primary-100 border-primary-300' };
    else if (score >= 80) cat = { label: 'Especial Muy Bueno',   color: 'text-secondary-700 bg-secondary-50 border-secondary-300' };
    return { puntuacionTotal: score.toFixed(2), categoria: cat };
  })();

  const toggleMulti = (setter) => (id) =>
    setter((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (evaluacion?.estado === 'Completada' || fase !== 9 || !completas || enviando) return;
    setEnviando(true);
    try {
      await onFinalizar({
        evaluacionId: evaluacion?.id,
        evaluacionNombre: evaluacion?.nombre,
        puntuacionTotal,
        categoria: categoria.label,
        nivelTueste: grupos[0].respuestas.nivelTueste,
        conclusion_catador: notaFinal,
        detalle_evaluacion: groupedDetail(grupos, notaFinal),
      });
      if (clave) {
        try { sessionStorage.removeItem(clave); } catch { /* Almacenamiento bloqueado. */ }
      }
    } catch {
      // El Provider muestra el error y el borrador queda disponible para reintentar.
    } finally {
      setEnviando(false);
    }
  };

  if (evaluacion?.estado === 'Completada') return (
    <ModalBase isOpen={isOpen} onClose={onClose} title="Hoja de catación enviada" size="full">
      <div className="space-y-4 p-6">
        <p className="font-semibold text-surface-900">Esta hoja está finalizada. Sus resultados son de solo consulta.</p>
        <p>Puntaje SCA: {evaluacion.puntuacionTotal ?? 'Sin registro'}</p>
        {evaluacion.fecha_catacion && <p>Fecha de envío: {new Date(evaluacion.fecha_catacion).toLocaleString('es-CO')}</p>}
        {evaluacion.conclusion_catador && <p className="whitespace-pre-line">{evaluacion.conclusion_catador}</p>}
        {evaluacion.detalle_evaluacion?.grupos?.map(item => <details key={item.numero} className="rounded-lg border border-surface-200 p-4">
          <summary className="cursor-pointer font-semibold">Grupo {item.numero} · {item.cantidad_tazas} tazas · {item.puntuacion} puntos</summary>
          <dl className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {Object.entries({ ...item.respuestas, ...item.uniformidad }).map(([label, value]) => <div key={label}>
              <dt className="text-sm text-surface-500 capitalize">{label.replace(/([A-Z])/g, ' $1')}</dt>
              <dd className="text-sm text-surface-900">{Array.isArray(value) ? value.join(', ') || 'Ninguno' : String(value ?? '') || 'Sin observación'}</dd>
            </div>)}
          </dl>
        </details>)}
        {!evaluacion.detalle_evaluacion?.grupos?.length && <p>Esta hoja no tiene detalle por grupos guardado.</p>}
        <Button type="button" variant="outline" onClick={onClose}>Cerrar</Button>
      </div>
    </ModalBase>
  );

  return (
    <ModalBase
      isOpen={isOpen}
      onClose={() => { if (!enviando) onClose(); }}
      title={evaluacion?.nombre || 'Hoja de Evaluación Sensorial SCA'}
      size="full"
    >
      <form onSubmit={handleSubmit}>
        <div className="space-y-4">
          <div className="rounded-lg bg-surface-50 px-3 py-2">
            <p className="break-words font-mono text-xs font-bold text-surface-700">
              {evaluacion?.codigo || evaluacion?.id || 'Sesión activa'}
            </p>
            {evaluacion?.objetivo && <p className="mt-1 text-xs text-surface-600">{evaluacion.objetivo}</p>}
          </div>

          <section className="rounded-xl border border-surface-200 bg-surface-50 p-3 sm:p-4">
            <h3 className="text-sm font-semibold text-surface-900">Una muestra de 5 tazas</h3>
            <p className="mt-1 text-xs text-surface-600">Evalúa en conjunto las cinco tazas de esta muestra. Su resultado se guardará únicamente en la preoferta correspondiente.</p>
            <div role="group" aria-label="Seleccionar grupo de cinco tazas" className="mt-3 grid grid-cols-1 gap-1.5 sm:gap-2">
              {grupos.map((item, indice) => {
                const terminado = groupComplete(item);
                const activo = fase < 9 && indice === indiceGrupo;
                return <button key={item.numero} type="button" disabled={enviando}
                  aria-pressed={activo} aria-label={`Grupo ${item.numero}, 5 tazas${terminado ? ", completado" : ""}`}
                  onClick={() => { setIndiceGrupo(indice); setFase(Array.from({ length: 9 }, (_, n) => n).find((n) => !item.confirmadas.includes(n)) ?? 0); setErrorGrupo(''); }}
                  className={cn('relative flex min-w-0 flex-col items-center gap-1 rounded-lg border px-1 py-2 text-xs font-semibold',
                    activo ? 'border-brand-terracota bg-brand-tint text-brand-terracota' : 'border-surface-200 bg-white text-surface-700')}>
                  <Coffee className="h-5 w-5" aria-hidden="true" />
                  <span>Muestra {evaluacion?.numero_muestra ?? 1}</span><span className="text-[10px] font-normal">5 tazas</span>
                  {terminado && <Check className="absolute right-1 top-1 h-3 w-3 text-emerald-700" aria-hidden="true" />}
                </button>;
              })}
            </div>
            <p className="mt-3 text-xs font-semibold text-surface-700" aria-live="polite">
              {fase < 9 ? `Muestra ${evaluacion?.numero_muestra ?? 1} · ${grupo.confirmadas.length}/9 fases confirmadas` : 'Muestra completada'}
            </p>
          </section>
          <div role="group" aria-label="Ir a una fase">
            <p className="mb-2 text-xs font-semibold text-surface-700">Ir a una fase</p>
            <div className="flex flex-wrap gap-2">
              {FASES.map((nombre, indice) => (
                <Button key={nombre} type="button" size="sm" variant={fase === indice ? 'primary' : 'outline'}
                  disabled={enviando}
                  aria-current={fase === indice ? 'step' : undefined}
                  aria-label={indice < 8 ? `Fase ${indice + 1}: ${nombre}` : nombre}
                  title={nombre} onClick={() => setFase(indice)}>
                  {indice < 8 ? `Fase ${indice + 1}` : indice === 8 ? 'Defectos' : 'Resultado'}
                </Button>
              ))}
            </div>
          </div>


        </div>

        <div key={`${fase}-${indiceGrupo}`} className="mt-4 max-h-[40dvh] overflow-y-auto pr-1">
          {fase < 9 && <h2 className="mb-2 text-base font-bold text-surface-900">Grupo {indiceGrupo + 1} · {FASES[fase]}</h2>}

          {/* ════════════════════════════════════════════════════
              FASE 1 — EVALUACIÓN DESCRIPTIVA
          ════════════════════════════════════════════════════ */}
          <div className="py-4" hidden={fase !== 0}>

            {/* Nivel de tueste */}
            <SubSection label="Nivel de tueste">
              <RoastLevelBar value={respuestas.nivelTueste} onChange={actualizar('nivelTueste')} />
            </SubSection>

            {/* Fragancia */}
            <SubSection label="Fragancia">
              <p className="text-[11px] text-surface-500 -mt-1">Intensidad</p>
              <IntensityBar value={respuestas.intensidadFragancia} onChange={actualizar('intensidadFragancia')} />
            </SubSection>

            {/* Aroma */}
            <SubSection label="Aroma">
              <p className="text-[11px] text-surface-500 -mt-1">Intensidad</p>
              <IntensityBar value={respuestas.intensidadAroma} onChange={actualizar('intensidadAroma')} />
            </SubSection>

            {/* Descriptores de fragancia */}
            <SubSection>
              <DescriptoresSelector
                titulo="Selecciona al menos una opción:"
                selected={respuestas.descriptoresFragancia}
                onChange={actualizar('descriptoresFragancia')}
              />
            </SubSection>

            <NoteField value={respuestas.notaFragancia} onChange={actualizar('notaFragancia')} />
          </div>


          {/* ════════════════════════════════════════════════════
              FASE 2 — EVALUACIÓN AFECTIVA (FRAGANCIA/AROMA)
          ════════════════════════════════════════════════════ */}
          <div className="py-4" hidden={fase !== 1}>

            <SubSection label="Fragancia">
              <RatingScale1to9 value={respuestas.afectivaFragancia} onChange={actualizar('afectivaFragancia')} />
            </SubSection>

            <SubSection label="Aroma">
              <RatingScale1to9 value={respuestas.afectivaAroma} onChange={actualizar('afectivaAroma')} />
            </SubSection>

            <NoteField value={respuestas.notaAfectivaFragancia} onChange={actualizar('notaAfectivaFragancia')} />
          </div>


          {/* ════════════════════════════════════════════════════
              FASE 3 — SABOR Y SABOR RESIDUAL (DESCRIPTIVA)
          ════════════════════════════════════════════════════ */}
          <div className="py-4" hidden={fase !== 2}>

            <SubSection label="Sabor">
              <p className="text-[11px] text-surface-500 -mt-1">Intensidad</p>
              <IntensityBar value={respuestas.intensidadSabor} onChange={actualizar('intensidadSabor')} />
            </SubSection>

            <SubSection label="Sabor Residual (Aftertaste)">
              <p className="text-[11px] text-surface-500 -mt-1">Intensidad</p>
              <IntensityBar value={respuestas.intensidadSaborResidual} onChange={actualizar('intensidadSaborResidual')} />
            </SubSection>

            <SubSection>
              <DescriptoresSelector
                titulo="Descriptores de sabor:"
                selected={respuestas.descriptoresSabor}
                onChange={actualizar('descriptoresSabor')}
              />
            </SubSection>

            <SubSection label="Gustos Predominantes">
              <Chips items={GUSTOS} selected={respuestas.gustos} onToggle={toggleMulti(actualizar('gustos'))} />
            </SubSection>

            <NoteField value={respuestas.notaSabor} onChange={actualizar('notaSabor')} />
            <details className="mt-4 rounded-lg border border-surface-200 p-3 text-sm">
              <summary className="cursor-pointer font-semibold">Comparar sabor entre grupos</summary>
              <ul className="mt-2 divide-y divide-surface-100">
                {grupos.map((item, indice) => (
                  <li key={indice} className="py-2">
                    <strong>Grupo {indice + 1}</strong>{' · '}
                    {item.confirmadas.includes(2)
                      ? `Sabor ${item.respuestas.intensidadSabor} · Residual ${item.respuestas.intensidadSaborResidual}${item.respuestas.notaSabor ? ` · ${item.respuestas.notaSabor}` : ''}`
                      : 'Pendiente de confirmar'}
                  </li>
                ))}
              </ul>
            </details>
          </div>


          {/* ════════════════════════════════════════════════════
              FASE 4 — SABOR (AFECTIVA)
          ════════════════════════════════════════════════════ */}
          <div className="py-4" hidden={fase !== 3}>

            <SubSection label="Sabor">
              <RatingScale1to9 value={respuestas.afectivoSabor} onChange={actualizar('afectivoSabor')} />
            </SubSection>

            <SubSection label="Sabor Residual">
              <RatingScale1to9 value={respuestas.afectivoSaborResidual} onChange={actualizar('afectivoSaborResidual')} />
            </SubSection>

            <NoteField value={respuestas.notaAfectivoSabor} onChange={actualizar('notaAfectivoSabor')} />
          </div>


          {/* ════════════════════════════════════════════════════
              FASE 5 — ACIDEZ
          ════════════════════════════════════════════════════ */}
          <div className="py-4" hidden={fase !== 4}>

            <SubSection label="Intensidad">
              <IntensityBar value={respuestas.intensidadAcidez} onChange={actualizar('intensidadAcidez')} />
            </SubSection>

            <SubSection label="Calidad / Agrado">
              <RatingScale1to9 value={respuestas.afectivoAcidez} onChange={actualizar('afectivoAcidez')} />
            </SubSection>

            <NoteField value={respuestas.notaAcidez} onChange={actualizar('notaAcidez')} placeholder="Tipo: málica, cítrica, fosfórica..." />
          </div>


          {/* ════════════════════════════════════════════════════
              FASE 6 — DULZOR
          ════════════════════════════════════════════════════ */}
          <div className="py-4" hidden={fase !== 5}>

            <SubSection label="Intensidad">
              <IntensityBar value={respuestas.intensidadDulzor} onChange={actualizar('intensidadDulzor')} />
            </SubSection>

            <SubSection label="Calidad / Agrado">
              <RatingScale1to9 value={respuestas.afectivoDulzor} onChange={actualizar('afectivoDulzor')} />
            </SubSection>

            <NoteField value={respuestas.notaDulzor} onChange={actualizar('notaDulzor')} placeholder="Caña, panela, melaza, caramelo..." />
          </div>


          {/* ════════════════════════════════════════════════════
              FASE 7 — SENSACIÓN EN BOCA
          ════════════════════════════════════════════════════ */}
          <div className="py-4" hidden={fase !== 6}>

            <SubSection label="Intensidad">
              <IntensityBar value={respuestas.intensidadBoca} onChange={actualizar('intensidadBoca')} />
            </SubSection>

            <SubSection label="Textura / Cualidad">
              <Chips items={TEXTURAS} selected={respuestas.texturas} onToggle={toggleMulti(actualizar('texturas'))} />
            </SubSection>

            <SubSection label="Calidad / Agrado">
              <RatingScale1to9 value={respuestas.afectivoBoca} onChange={actualizar('afectivoBoca')} />
            </SubSection>

            <NoteField value={respuestas.notaBoca} onChange={actualizar('notaBoca')} placeholder="Sensación táctil, peso, textura..." />
          </div>


          {/* ════════════════════════════════════════════════════
              FASE 8 — IMPRESIÓN GLOBAL
          ════════════════════════════════════════════════════ */}
          <div className="py-4" hidden={fase !== 7}>

            <SubSection label="Calidad / Agrado Global">
              <RatingScale1to9 value={respuestas.afectivoGlobal} onChange={actualizar('afectivoGlobal')} />
            </SubSection>

            <NoteField value={respuestas.notaGlobal} onChange={actualizar('notaGlobal')} placeholder="Balance general, armonía, estructura..." />
          </div>


          {/* ════════════════════════════════════════════════════
              UNIFORMIDAD Y DEFECTOS
          ════════════════════════════════════════════════════ */}
          <div className="py-4" hidden={fase !== 8}>
            <div className="flex items-center gap-2.5 mb-4">
              <span className="inline-flex items-center gap-1.5 bg-amber-500 text-white text-[11px] font-bold px-3 py-1 rounded-full select-none">
                <AlertTriangle className="w-3 h-3" />
                Defectos
              </span>
              <span className="text-sm font-semibold text-surface-800">Uniformidad y defectos · Grupo {indiceGrupo + 1}</span>
            </div>
            <p className="mb-4 text-xs text-surface-600">Identifica excepciones entre las cinco tazas de este grupo. Las fases sensoriales se califican una sola vez para el grupo completo.</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              <TazasSelector
                groupNumber={indiceGrupo + 1}
                label="Tazas No Uniformes"
                sublabel={`Solo las tazas con inconsistencia dentro del grupo ${indiceGrupo + 1}`}
                selectedCups={tazasNoUniformes}
                onToggleCup={(n) => actualizarUniformidad('tazasNoUniformes', (prev) => prev.includes(n) ? prev.filter((x) => x !== n) : [...prev, n])}
                colorScheme="amber"
              />
              <TazasSelector
                groupNumber={indiceGrupo + 1}
                label="Tazas Defectuosas"
                sublabel={`Solo las tazas con defecto dentro del grupo ${indiceGrupo + 1}`}
                selectedCups={tazasDefectuosas}
                onToggleCup={(n) => actualizarUniformidad('tazasDefectuosas', (prev) => prev.includes(n) ? prev.filter((x) => x !== n) : [...prev, n])}
                colorScheme="red"
              />
            </div>

            <SubSection label="Tipo de Defecto">
              <div className="flex flex-wrap gap-2">
                {DEFECTOS.map((def) => {
                  const isSelected = tipoDefecto === def.id;
                  return (
                    <button
                      key={def.id}
                      type="button"
                      onClick={() => actualizarUniformidad('tipoDefecto', def.id)}
                      className={cn(
                        'text-xs px-3 py-1.5 rounded-full font-semibold border transition-all cursor-pointer',
                        isSelected
                          ? def.id === 'ninguno'
                            ? 'bg-primary-600 text-white border-primary-600'
                            : 'bg-accent-600 text-white border-accent-600'
                          : 'bg-white text-surface-600 border-surface-200 hover:border-surface-400'
                      )}
                    >
                      {isSelected && <span className="mr-1">✓</span>}
                      {def.label}
                    </button>
                  );
                })}
              </div>
            </SubSection>
          </div>


          {/* ════════════════════════════════════════════════════
              RESULTADO FINAL
          ════════════════════════════════════════════════════ */}
          <div className="py-4 space-y-4" hidden={fase !== 9}>
            {!completas && <p className="text-sm text-surface-600">Completa todas las fases de esta muestra antes de enviar la evaluación.</p>}
            <div className="overflow-x-auto rounded-xl border border-surface-200">
              <table className="w-full text-left text-sm">
                <thead className="bg-surface-50 text-surface-600"><tr><th className="p-3">Grupo</th><th className="p-3">Evaluación conjunta</th><th className="p-3">Puntuación</th><th className="p-3">Revisión</th></tr></thead>
                <tbody>{grupos.map((item, indice) => <tr key={item.numero} className="border-t border-surface-200">
                  <td className="p-3 font-semibold">Grupo {item.numero}</td><td className="p-3">5 tazas · {item.confirmadas.length}/9 fases</td>
                  <td className="p-3">{groupComplete(item) ? groupScore(item).toFixed(2) : 'Pendiente'}</td>
                  <td className="p-3"><button type="button" disabled={enviando} onClick={() => { setIndiceGrupo(indice); setFase(0); }} className="font-semibold text-brand-terracota hover:underline">Revisar grupo</button></td>
                </tr>)}</tbody>
              </table>
            </div>
            {/* Tarjeta de score */}
            <div className="bg-surface-50 border border-surface-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="flex items-end gap-2">
                <Award className="w-6 h-6 text-primary-600 mb-0.5 flex-shrink-0" />
                <div>
                  <span className="text-[10px] uppercase tracking-widest text-surface-400 font-bold block">
                    Puntaje de la muestra de cinco tazas
                  </span>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-4xl font-extrabold text-surface-900 font-mono leading-none">
                      {puntuacionTotal}
                    </span>
                    <span className="text-sm text-surface-400">/ 100</span>
                  </div>
                </div>
              </div>
              <div className="flex-1 space-y-1.5">
                <SegmentedProgress
                  value={Math.round(Number(puntuacionTotal))}
                  segments={20}
                  showPercentage={false}
                  className="gap-[3px]"
                />
                <span className={cn('inline-block text-[11px] font-bold px-3 py-0.5 rounded-full border', categoria.color)}>
                  {categoria.label}
                </span>
              </div>
            </div>

            {/* Nota final */}
            <div>
              <label className="block text-[10px] uppercase tracking-widest font-semibold text-surface-400 mb-1.5 flex items-center gap-1.5">
                <FileText className="w-3 h-3" />
                Conclusión del Catador
              </label>
              <textarea
                rows={3}
                value={notaFinal}
                onChange={(e) => setNotaFinal(e.target.value)}
                placeholder="Dictamen final: viabilidad comercial, destino, recomendaciones de tostado..."
                className="w-full text-xs rounded-xl border border-surface-200 p-3 bg-surface-50 text-surface-800 placeholder-surface-300 focus:ring-2 focus:ring-primary-500 focus:outline-none focus:bg-white transition-colors"
              />
            </div>
          </div>

        </div>

        {/* Botones */}
        <div className="mt-2 flex flex-wrap items-center justify-end gap-3 border-t border-surface-200 pt-3">
          <Button type="button" variant="outline" disabled={enviando} onClick={onClose}>Cerrar hoja</Button>
          {errorGrupo && <p role="alert" className="w-full text-sm text-danger-700">{errorGrupo}</p>}
          {fase < 9 ? (
            <Button type="button" disabled={enviando} onClick={confirmarFaseGrupo}>
              {fase < 8 ? 'Confirmar fase y continuar' : indiceGrupo < 4 ? 'Terminar grupo y continuar' : 'Terminar grupo y revisar resultado'}
            </Button>
          ) : (
            <Button type="submit" disabled={!completas} loading={enviando}>
              <Send className="h-4 w-4" /> Enviar evaluación de los una muestra
            </Button>
          )}
        </div>
      </form>
    </ModalBase>
  );
}
