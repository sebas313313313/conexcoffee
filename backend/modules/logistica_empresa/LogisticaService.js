import { randomUUID } from 'node:crypto';
import { DomainError } from '../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../utils/errorCatalog.js';
import Repository from './LogisticaRepository.js';
import EvaluacionFisica from '../evaluaciones_fisicas/EvaluacionFisica.js';
import { physicalDetails } from '../evaluaciones_fisicas/physicalDetails.js';

const invalid = (message) => new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code, message, null, 422);
const denied = () => new DomainError(ERROR_CATALOG.ROLE_UNAUTHORIZED.code, 'No tienes acceso a esta operación logística', null, 403);
const conflict = (message) => new DomainError(ERROR_CATALOG.DUPLICATE_RESOURCE.code, message, null, 409);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (id) => { if (!UUID.test(String(id))) throw invalid('Identificador inválido'); return id; };
const num = (value, label, zero = false) => {
  const n = Number(value);
  if (value == null || value === '' || !Number.isFinite(n) || (zero ? n < 0 : n <= 0) || n > 99999999) throw invalid(`Indica ${label} válido`);
  return Math.round(n * 100) / 100;
};
const grams = (n) => Math.round(Number(n) * 100);

export function validateLoad(capacity, current, weights) {
  if (grams(current) + weights.reduce((sum, value) => sum + grams(value), 0) > grams(capacity)) throw conflict('El excelso seleccionado supera la capacidad disponible del contenedor');
}

export function trillaState(row) {
  if (!row.trilla_id) return 'pendiente';
  if (!row.informe_id) return 'en_evaluacion';
  if (!row.es_conforme) return 'rechazado';
  if (row.evaluacion_id === row.informe_id && ['en_trilla', 'consolidado'].includes(row.estado_trilla)) return row.estado_trilla;
  return 'aprobado';
}

export default class LogisticaService {
  constructor(repository = new Repository()) { this.repo = repository; }

  async empresa(actor, tx) {
    if (actor?.userRole !== 'EMPRESA_EXPORTADORA') throw denied();
    const profile = await this.repo.one('SELECT id FROM personas.empresas_exportadoras WHERE usuario_id=:uid', { uid: actor.userId }, tx);
    if (!profile) throw denied();
    return profile.id;
  }
  async laboratorio(actor, tx) {
    if (actor?.userRole !== 'LABORATORIO') throw denied();
    const lab = await this.repo.one('SELECT id,empresa_id FROM personas.laboratorios WHERE usuario_id=:uid AND activo=true', { uid: actor.userId }, tx);
    if (!lab) throw denied();
    return lab;
  }
  async preoferta(id, empresaId, tx) {
    const pre = await this.repo.one('SELECT * FROM cosechas.preofertas WHERE id=:id FOR UPDATE', { id: uuid(id) }, tx);
    if (!pre) throw invalid('La preoferta no existe');
    const owner = pre.empresa_aliada_asignada_id || (await this.repo.one('SELECT empresa_exportadora_id AS id FROM personas.caficultores WHERE id=:id', { id: pre.caficultor_id }, tx))?.id;
    if (owner !== empresaId) throw denied();
    if (!['OFERTA_PUBLICADA','CONTRATADA'].includes(pre.estado)) throw invalid('Solo se puede preparar café aprobado para oferta');
    return pre;
  }

  async trillas(actor, tx, preId = null, empresaOverride = null) {
    let where;
    const params = {};
    if (actor.userRole === 'LABORATORIO') {
      params.lab = (await this.laboratorio(actor, tx)).id;
      where = 't.laboratorio_id=:lab';
    } else {
      params.empresa = empresaOverride || await this.empresa(actor, tx);
      where = 'COALESCE(p.empresa_aliada_asignada_id,c.empresa_exportadora_id)=:empresa';
    }
    if (preId) { params.preId = uuid(preId); where += ' AND p.id=:preId'; }
    const rows = await this.repo.rows(`SELECT p.id AS oferta_id,p.codigo_preoferta,p.cantidad_kg,
      c.nombres,c.apellidos,c.numero_documento,c.telefono_movil,f.nombre_finca,v.nombre AS variedad,
      t.id AS trilla_id,t.laboratorio_id,l.nombre_laboratorio,t.peso_recibido_kg,t.fecha_recepcion,
      pub.empaque_kg AS empaque_publicado_kg,pub.instrucciones_empaque,
      t.observaciones_recepcion,t.estado AS estado_trilla,t.evaluacion_id,t.malla,t.norma,t.empaque_kg,
      t.excelso_kg,t.pasillas_kg,t.observaciones,t.fecha_consolidacion,
      e.id AS informe_id,e.es_conforme,e.codigo_analisis,e.fecha_analisis,e.humedad_porcentaje,
      e.densidad_g_l,e.analista_nombre,e.motivo_no_conformidad,
      a.contenedor_id,co.codigo_contenedor
      FROM cosechas.preofertas p JOIN personas.caficultores c ON c.id=p.caficultor_id
      LEFT JOIN agronomia.fincas f ON f.id=p.finca_id LEFT JOIN agronomia.variedades_cafe v ON v.id=p.variedad_id
      LEFT JOIN cosechas.trillas t ON t.preoferta_id=p.id
      LEFT JOIN cosechas.ofertas_publicadas pub ON pub.preoferta_id=p.id
      LEFT JOIN personas.laboratorios l ON l.id=t.laboratorio_id
      LEFT JOIN LATERAL (SELECT ef.* FROM calidad.evaluaciones_fisicas ef
        WHERE ef.trilla_id=t.id AND ef.etapa='FASE_2_TRILLADORA_DESTINO'
        AND ef.laboratorio_id=t.laboratorio_id AND ef.fecha_analisis>=t.fecha_recepcion
        ORDER BY ef.fecha_creacion DESC,ef.id DESC LIMIT 1) e ON true
      LEFT JOIN logistica.contenedor_ofertas a ON a.preoferta_id=p.id
      LEFT JOIN logistica.contenedores_virtuales co ON co.id=a.contenedor_id
      WHERE p.estado IN ('OFERTA_PUBLICADA','CONTRATADA') AND ${where} ORDER BY p.fecha_creacion DESC,p.id`, params, tx);
    return rows.map((r) => ({ ...r, estado: trillaState(r) }));
  }

  async recibir(preId, input, actor) {
    const weight = num(input.pesoRecibido, 'un peso recibido');
    const labId = uuid(input.laboratorioId);
    return this.repo.transaction(async (tx) => {
      const empresa = await this.empresa(actor, tx);
      await this.preoferta(preId, empresa, tx);
      const old = await this.repo.one('SELECT * FROM cosechas.trillas WHERE preoferta_id=:id FOR UPDATE', { id: preId }, tx);
      if (old && ['en_trilla', 'consolidado'].includes(old.estado)) throw conflict('La recepción no se puede cambiar después de iniciar la trilla');
      if (await this.repo.one("SELECT id FROM finanzas.pedidos_internacionales WHERE preoferta_id=:id AND pais_destino IS NOT NULL AND estado NOT IN ('CANCELADO','REEMBOLSADO','LOTE_SUSTITUIDO') LIMIT 1",{id:preId},tx)) throw conflict('La oferta tiene compras activas; conserva el peso y empaque acordados');
      if (await this.repo.one('SELECT preoferta_id FROM logistica.contenedor_ofertas WHERE preoferta_id=:id', { id: preId }, tx)) throw conflict('La oferta ya está asignada a un contenedor');
      const lab = await this.repo.one('SELECT id FROM personas.laboratorios WHERE id=:labId AND empresa_id=:empresa AND activo=true', { labId, empresa }, tx);
      if (!lab) throw invalid('Selecciona un laboratorio activo de tu empresa');
      return this.repo.one(`INSERT INTO cosechas.trillas(id,preoferta_id,empresa_id,laboratorio_id,peso_recibido_kg,observaciones_recepcion)
        VALUES(:id,:preId,:empresa,:labId,:weight,:notes)
        ON CONFLICT(preoferta_id) DO UPDATE SET laboratorio_id=EXCLUDED.laboratorio_id,peso_recibido_kg=EXCLUDED.peso_recibido_kg,
          fecha_recepcion=clock_timestamp(),observaciones_recepcion=EXCLUDED.observaciones_recepcion,
          evaluacion_id=NULL,malla=NULL,norma=NULL,empaque_kg=NULL,excelso_kg=NULL,pasillas_kg=NULL,fecha_actualizacion=now()
        RETURNING *`, { id: randomUUID(), preId, empresa, labId, weight, notes: String(input.observaciones || '').slice(0,1500) }, tx);
    });
  }

  async evaluar(trillaId, input, actor) {
    const values = {};
    for (const [field,max] of Object.entries({ peso_muestra_analizada_gramos:9999.99,humedad_porcentaje:99.99,densidad_g_l:9999.99,actividad_agua_aw:1,factor_rendimiento:999.99 })) {
      values[field] = Number(input[field]);
      if (!Number.isFinite(values[field]) || values[field]<=0 || values[field]>max) throw invalid('Completa las mediciones del laboratorio');
    }
    if (!String(input.analista_nombre || '').trim() || typeof input.es_conforme !== 'boolean') throw invalid('Indica el analista y la conformidad de la muestra');
    for (const field of ['defectos_primer_grupo','defectos_segundo_grupo']) {
      values[field] = Number(input[field] ?? 0);
      if (!Number.isInteger(values[field]) || values[field]<0) throw invalid('El conteo de defectos debe ser un entero no negativo');
    }
    return this.repo.transaction(async (tx) => {
      const lab = await this.laboratorio(actor,tx);
      const operation = await this.repo.one('SELECT * FROM cosechas.trillas WHERE id=:id FOR UPDATE', { id: uuid(trillaId) },tx);
      if (!operation || operation.laboratorio_id!==lab.id) throw denied();
      if (operation.estado!=='en_evaluacion') throw conflict('La trilla ya empezó; no se puede reemplazar la evaluación');
      const pre = await this.repo.one('SELECT estado FROM cosechas.preofertas WHERE id=:id', { id:operation.preoferta_id },tx);
      if (!['OFERTA_PUBLICADA','CONTRATADA'].includes(pre?.estado)) throw invalid('La oferta ya no está aprobada');
      const existing = await this.repo.one('SELECT id FROM calidad.evaluaciones_fisicas WHERE trilla_id=:id AND fecha_analisis>=:fecha', { id:operation.id,fecha:operation.fecha_recepcion },tx);
      if (existing) throw conflict('Ya hay un informe de esta recepción. Registra una nueva recepción si se reacondicionó el café');
      return EvaluacionFisica.create({ codigo_analisis:`TR-${randomUUID().replace(/-/g,'').slice(0,26)}`,
        preoferta_id:operation.preoferta_id,laboratorio_id:lab.id,trilla_id:operation.id,etapa:'FASE_2_TRILLADORA_DESTINO',
        fecha_analisis:new Date(),analista_nombre:input.analista_nombre.trim().slice(0,100),...values,...physicalDetails(input),
        es_conforme:input.es_conforme && values.humedad_porcentaje<=12.5,
        motivo_no_conformidad:values.humedad_porcentaje>12.5 ? 'Humedad superior al límite de trilla configurado (12.5 %)' : String(input.motivo_no_conformidad || '') || null,
      },{transaction:tx});
    });
  }

  async preparar(preId,input,actor,consolidar=false) {
    const malla=Number(input.malla), empaque=Number(input.empaqueKg), norma=String(input.norma||'').trim();
    if (!Number.isInteger(malla)||malla<1||malla>100||![25,35,70].includes(empaque)||!norma||norma.length>120) throw invalid('Indica malla, norma y empaque de 25, 35 o 70 kg');
    return this.repo.transaction(async(tx)=>{
      const empresa=await this.empresa(actor,tx);
      await this.preoferta(preId,empresa,tx);
      const publication=await this.repo.one('SELECT empaque_kg FROM cosechas.ofertas_publicadas WHERE preoferta_id=:id',{id:preId},tx);
      if(publication?.empaque_kg && Number(publication.empaque_kg)!==empaque)throw invalid('El empaque debe coincidir con el publicado en la oferta');
      const operation=await this.repo.one('SELECT * FROM cosechas.trillas WHERE preoferta_id=:id FOR UPDATE',{id:uuid(preId)},tx);
      if (!operation) throw invalid('Registra primero la recepción');
      if (await this.repo.one('SELECT preoferta_id FROM logistica.contenedor_ofertas WHERE preoferta_id=:id',{id:preId},tx)) throw conflict('Retira la oferta del contenedor antes de modificar la trilla');
      const [current]=await this.trillas(actor,tx,preId);
      if (!['aprobado','en_trilla'].includes(current.estado)) throw invalid('Se requiere la segunda evaluación aprobada para iniciar o finalizar la trilla');
      const hasWeights=consolidar || (input.excelsoKg!=='' && input.excelsoKg!=null) || (input.pasillasKg!=='' && input.pasillasKg!=null);
      const excelso=hasWeights ? num(input.excelsoKg,'un peso de excelso') : null;
      const pasillas=hasWeights ? num(input.pasillasKg,'un peso de pasillas',true) : null;
      if (hasWeights && grams(excelso)+grams(pasillas)>grams(operation.peso_recibido_kg)) throw invalid('Excelso y pasillas superan el peso recibido');
      return this.repo.one(`UPDATE cosechas.trillas SET estado=:estado,evaluacion_id=:evaluation,malla=:malla,norma=:norma,empaque_kg=:empaque,
        excelso_kg=:excelso,pasillas_kg=:pasillas,observaciones=:notes,fecha_consolidacion=:fecha,fecha_actualizacion=now()
        WHERE id=:id RETURNING *`,{estado:consolidar?'consolidado':'en_trilla',evaluation:current.informe_id,malla,norma,empaque,excelso,pasillas,
          notes:String(input.observaciones||'').slice(0,1500),fecha:consolidar?new Date():null,id:operation.id},tx);
    });
  }
}
