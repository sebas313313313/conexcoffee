import { randomUUID } from 'node:crypto';
import { sequelize } from '../../../config/database.js';
import { DomainError } from '../../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../../utils/errorCatalog.js';
import Workflow from './PreofertaWorkflowService.js';

const fail = (message, status = 422) => new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code, message, null, status);
const cancelled = "('CANCELADO','REEMBOLSADO','LOTE_SUSTITUIDO')";
export function validateSacks(value, available) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) throw fail('Selecciona una cantidad entera de sacos, sin fracciones');
  if (value > available) throw fail('La cantidad de sacos supera el stock disponible', 409);
  return value;
}
export const sameDestination = (a, b) => String(a || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLowerCase()
  === String(b || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLowerCase();

export default class OfertasPublicasService {
  async rows(sql, replacements = {}, transaction) { return (await sequelize.query(sql, { replacements, transaction }))[0]; }

  async listar(id = null, transaction = null) {
    const rows = await this.rows(`SELECT p.id,p.codigo_preoferta,p.proceso,p.cantidad_kg,
      f.nombre_finca,f.departamento,f.municipio,v.nombre AS variedad,
      o.precio_kg_usd,o.precio_kg_cop,o.trm_cop,o.fecha_trm,o.instrucciones_empaque,
      o.empaque_kg AS empaque_publicado_kg,o.fecha_publicacion,t.id AS trilla_id,t.excelso_kg,t.empaque_kg,
      initial.humedad_porcentaje,initial.densidad_g_l,initial.actividad_agua_aw,initial.factor_rendimiento,
      initial.es_conforme AS analisis_fisico_conforme,
      (t.estado='consolidado' AND ef.es_conforme=true AND ef.id=t.evaluacion_id
        AND (o.empaque_kg IS NULL OR o.empaque_kg=t.empaque_kg)) AS trilla_lista,
      COALESCE((SELECT SUM(ped.cantidad_unidades) FROM finanzas.pedidos_internacionales ped
        WHERE ped.preoferta_id=p.id AND ped.estado NOT IN ${cancelled}),0)::int AS sacos_reservados
      FROM cosechas.ofertas_publicadas o JOIN cosechas.preofertas p ON p.id=o.preoferta_id
      LEFT JOIN agronomia.fincas f ON f.id=p.finca_id
      LEFT JOIN agronomia.variedades_cafe v ON v.id=p.variedad_id
      LEFT JOIN cosechas.trillas t ON t.preoferta_id=p.id
      LEFT JOIN LATERAL(SELECT e.* FROM calidad.evaluaciones_fisicas e
        WHERE e.preoferta_id=p.id AND e.etapa='FASE_1_FINCA_MUESTRA'
        AND (p.laboratorio_asignado_id IS NULL OR e.laboratorio_id=p.laboratorio_asignado_id)
        ORDER BY e.fecha_creacion DESC,e.id DESC LIMIT 1) initial ON true
      LEFT JOIN LATERAL(SELECT e.id,e.es_conforme FROM calidad.evaluaciones_fisicas e
        WHERE e.trilla_id=t.id AND e.laboratorio_id=t.laboratorio_id AND e.fecha_analisis>=t.fecha_recepcion
        AND e.etapa='FASE_2_TRILLADORA_DESTINO' ORDER BY e.fecha_creacion DESC,e.id DESC LIMIT 1) ef ON true
      WHERE p.estado='OFERTA_PUBLICADA' ${id ? 'AND p.id=:id' : ''}
      ORDER BY o.fecha_publicacion DESC,p.id`, id ? { id } : {}, transaction);
    const flows = await new Workflow().snapshots(rows.map(r => r.id), transaction);
    return rows.map(row => {
      const flow = flows.find(f => f.id === row.id);
      const available = row.trilla_lista && [25,35,70].includes(Number(row.empaque_kg)) ? Math.max(0, Math.floor(Number(row.excelso_kg) / Number(row.empaque_kg)) - row.sacos_reservados) : 0;
      return { ...row, sacos_disponibles: available, resultado_catacion: flow?.resultado_catacion ?? null,
        conclusiones_catacion: flow?.conclusiones_catacion ?? null,
        disponible_compra: available > 0 };
    });
  }

  async comprar(id, input, actor) {
    if (actor?.userRole !== 'COMPRADOR_INTERNACIONAL') throw fail('Inicia sesión como comprador para comprar una oferta', 403);
    return sequelize.transaction(async transaction => {
      const [pre] = await this.rows('SELECT id,estado FROM cosechas.preofertas WHERE id=:id FOR UPDATE', { id }, transaction);
      if (pre?.estado !== 'OFERTA_PUBLICADA') throw fail('La oferta no está publicada', 409);
      const [buyer] = await this.rows('SELECT * FROM personas.compradores_internacionales WHERE usuario_id=:uid AND activo=true', { uid: actor.userId }, transaction);
      if (!buyer) throw fail('Tu cuenta no tiene un perfil de comprador activo', 403);
      const [offer] = await this.listar(id, transaction);
      const sacks = validateSacks(input.cantidad_sacos, offer?.sacos_disponibles ?? 0);
      const port = String(input.puerto_destino || '').trim();
      if (!port || port.length > 50) throw fail('Indica el puerto de destino (máximo 50 caracteres)');
      const kilos = Math.round(sacks * Number(offer.empaque_kg) * 100) / 100;
      const total = Math.round(kilos * Number(offer.precio_kg_usd) * 100) / 100;
      if (total > 9999999999.99) throw fail('El valor del pedido supera el máximo permitido; reduce la cantidad de sacos');
      const advance = Math.round(total * 30) / 100;
      const [order] = await this.rows(`INSERT INTO finanzas.pedidos_internacionales
        (id,codigo_pedido,comprador_id,contenedor_id,preoferta_id,formato,cantidad_unidades,total_kilos,precio_por_kilo_usd,
         monto_total_usd,porcentaje_anticipo,monto_anticipo_usd,porcentaje_saldo,monto_saldo_usd,estado,pais_destino,puerto_destino)
        VALUES(:orderId,:code,:buyer,NULL,:id,:format,:sacks,:kilos,:price,:total,30,:advance,70,:balance,'PENDIENTE_ANTICIPO_30',:country,:port) RETURNING *`,
      { orderId: randomUUID(), code: `PED-${randomUUID().slice(0, 20)}`, buyer: buyer.id, id,
        format: `SACO_${offer.empaque_kg}KG`, sacks, kilos, price: offer.precio_kg_usd,
        total, advance, balance: Math.round((total - advance) * 100) / 100, country: buyer.pais_destino, port }, transaction);
      return order;
    });
  }

  async compras(actor) {
    let where;
    if (actor?.userRole === 'COMPRADOR_INTERNACIONAL') where = 'b.usuario_id=:uid';
    else if (actor?.userRole === 'EMPRESA_EXPORTADORA') where = 'e.usuario_id=:uid';
    else throw fail('No tienes acceso a estos pedidos', 403);
    return this.rows(`SELECT ped.*,p.codigo_preoferta,v.nombre AS variedad,b.nombre_empresa AS comprador,
      t.estado AS estado_trilla,t.excelso_kg,t.empaque_kg
      FROM finanzas.pedidos_internacionales ped
      JOIN cosechas.ofertas_publicadas o ON o.preoferta_id=ped.preoferta_id
      JOIN cosechas.preofertas p ON p.id=ped.preoferta_id
      JOIN personas.compradores_internacionales b ON b.id=ped.comprador_id
      JOIN personas.caficultores c ON c.id=p.caficultor_id
      JOIN personas.empresas_exportadoras e ON e.id=COALESCE(p.empresa_aliada_asignada_id,c.empresa_exportadora_id)
      LEFT JOIN agronomia.variedades_cafe v ON v.id=p.variedad_id
      LEFT JOIN cosechas.trillas t ON t.preoferta_id=p.id
      WHERE ${where} ORDER BY ped.fecha_pedido DESC,ped.id`, { uid: actor.userId });
  }
}
