import { sequelize } from '../../config/database.js';
import { DomainError } from '../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../utils/errorCatalog.js';
import Workflow from '../preofertas/services/PreofertaWorkflowService.js';
import OfertasPublicasService from '../preofertas/services/OfertasPublicasService.js';
import ContenedorService from '../logistica_empresa/ContenedorService.js';

const denied = message => new DomainError(ERROR_CATALOG.ROLE_UNAUTHORIZED.code, message, null, 403);
const freeOffer = "(p.estado='OFERTA_LIBRE' AND (p.fecha_expiracion_oferta_libre IS NULL OR p.fecha_expiracion_oferta_libre>now()))";
const readFlow = flow => Object.fromEntries(Object.entries(flow || {}).filter(([key]) => !key.startsWith('puede_')));
export default class BrokerPanelService {
  constructor(db = sequelize, workflow = new Workflow(), catalog = new OfertasPublicasService(), containers = new ContenedorService()) {
    this.db = db; this.workflow = workflow; this.catalog = catalog; this.containers = containers;
  }
  async rows(sql, replacements, transaction) { return (await this.db.query(sql, { replacements, transaction, logging: false }))[0]; }
  async perfil(actor,transaction) {
    if (actor?.rol_principal !== 'BROKER' || !actor?.id) throw denied('Esta consulta requiere un broker autenticado');
    const [profile] = await this.rows(`SELECT id,empresa_exportadora_is AS empresa_id,pais_operacion
      FROM personas.brokers WHERE usuario_id=:uid AND activo=true ${transaction ? 'FOR SHARE' : ''}`, { uid: actor.id },transaction);
    if (!profile) throw denied('Tu cuenta no tiene un perfil de broker activo');
    if (!profile.empresa_id) throw denied('Tu broker aún no está vinculado a una empresa exportadora');
    return profile;
  }
  async preofertas(actor,{incluirLibres=false}={}) {
    const profile = await this.perfil(actor);
    const rows = await this.rows(`SELECT p.id,p.codigo_preoferta,p.estado,p.proceso,p.secado,p.cantidad_kg,
      p.precio_esperado_cop,p.fecha_recoleccion,p.fecha_creacion,
      CASE WHEN COALESCE(p.empresa_aliada_asignada_id,c.empresa_exportadora_id)=:empresa THEN 'EMPRESA' ELSE 'LIBRE' END AS alcance,
      f.nombre_finca,f.departamento,f.municipio,f.altitud_msnm,f.foto_portada_url,
      f.certificaciones,f.historia_familiar,v.nombre AS variedad,
      trim(concat_ws(' ',c.nombres,c.apellidos)) AS caficultor
      FROM cosechas.preofertas p
      JOIN personas.caficultores c ON c.id=p.caficultor_id
      LEFT JOIN agronomia.fincas f ON f.id=p.finca_id
      LEFT JOIN agronomia.variedades_cafe v ON v.id=p.variedad_id
      WHERE (COALESCE(p.empresa_aliada_asignada_id,c.empresa_exportadora_id)=:empresa ${incluirLibres ? `OR ${freeOffer}` : ''})
      ORDER BY p.fecha_creacion DESC,p.id`, { empresa: profile.empresa_id });
    const flows = await this.workflow.snapshots(rows.map(row => row.id));
    return rows.map(row => {
      const flow = flows.find(item => item.id === row.id);
      const complete = Number(flow?.catadores_total) > 0 && Number(flow.catadores_total) === Number(flow.catadores_completados);
      return { ...row, resultado_catacion: complete ? flow.resultado_catacion ?? null : null,
        estado_flujo: flow?.estado_flujo ?? row.estado,
        conclusiones_catacion: flow?.conclusiones_catacion ?? null };
    });
  }
  async ofertas(actor) {
    const visible = await this.preofertas(actor,{incluirLibres:true});
    if (!visible.length) return [];
    const catalog = await this.catalog.listar(); // Catálogo público: precio y stock oficiales.
    const byId = new Map(catalog.map(row => [row.id,row]));
    return visible.map(row => ({ ...row, ...(byId.get(row.id) || {}),
      tipo_registro:row.estado==='OFERTA_PUBLICADA'?'OFERTA_PUBLICADA':'PREOFERTA' }));
  }
  async detalleOferta(id,actor) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id))) {
      throw new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,'Identificador de oferta inválido',null,422);
    }
    return this.db.transaction(async transaction => {
      const profile=await this.perfil(actor,transaction);
      const [visible]=await this.rows(`SELECT p.id,p.codigo_preoferta,p.estado,
        CASE WHEN COALESCE(p.empresa_aliada_asignada_id,c.empresa_exportadora_id)=:empresa THEN 'EMPRESA' ELSE 'LIBRE' END AS alcance
        FROM cosechas.preofertas p JOIN personas.caficultores c ON c.id=p.caficultor_id
        WHERE p.id=:id AND (COALESCE(p.empresa_aliada_asignada_id,c.empresa_exportadora_id)=:empresa OR ${freeOffer})
        FOR SHARE OF p,c`,{id,empresa:profile.empresa_id},transaction);
      if(!visible)throw new DomainError(ERROR_CATALOG.NOT_FOUND.code,'Esta oferta no está disponible para tu broker',null,404);
      const detail=await this.workflow.detalleConsulta(id,transaction);
      const report=await this.workflow.resultadosConsulta(visible,transaction);
      const published=visible.estado==='OFERTA_PUBLICADA'?(await this.catalog.listar(id,transaction))[0] ?? null:null;
      return {...detail,alcance:visible.alcance,solo_lectura:true,flujo:readFlow(detail.flujo),
        laboratorio:readFlow(report),publicacion:published};
    });
  }
  async contenedores(actor, query = {}) {
    const profile = await this.perfil(actor);
    const { page, limit } = query;
    return this.containers.list({ page, limit, empresa_exportadora_id: profile.empresa_id }, { userId: actor.id, userRole: 'BROKER' });
  }
  async pedidos(actor) {
    const profile = await this.perfil(actor);
    return this.rows(`SELECT ped.id,ped.codigo_pedido,ped.comprador_id,ped.contenedor_id,ped.preoferta_id,
      ped.pais_destino,ped.puerto_destino,ped.formato,ped.cantidad_unidades,ped.total_kilos,
      ped.precio_por_kilo_usd,ped.monto_total_usd,ped.monto_anticipo_usd,ped.monto_saldo_usd,
      ped.porcentaje_anticipo,ped.porcentaje_saldo,ped.estado,ped.fecha_pedido,
      COALESCE(pagos.pagado,0) AS monto_pagado_confirmado_usd,
      GREATEST(ped.monto_total_usd-COALESCE(pagos.pagado,0),0) AS saldo_pendiente_confirmado_usd,
      (ped.monto_total_usd>0 AND COALESCE(pagos.pagado,0)>=ped.monto_total_usd) AS pago_completo_confirmado,
      to_jsonb(ent) AS envio_local,
      cnt.codigo_contenedor,p.codigo_preoferta,v.nombre AS variedad,f.nombre_finca,
      c.nombre_empresa AS comprador_empresa,c.direccion_entrega,c.ciudad AS ciudad_entrega,c.pais_destino AS pais_entrega,
      trim(concat_ws(' ',caf.nombres,caf.apellidos)) AS caficultor
      FROM finanzas.pedidos_internacionales ped
      JOIN logistica.contenedores_virtuales cnt ON cnt.id=ped.contenedor_id
      JOIN personas.compradores_internacionales c ON c.id=ped.comprador_id
      LEFT JOIN logistica.entregas_pedidos_broker ent ON ent.pedido_id=ped.id
      LEFT JOIN LATERAL (SELECT SUM(tp.monto_usd) AS pagado FROM finanzas.transacciones_pagos tp
        WHERE tp.pedido_id=ped.id AND tp.estado_pago='EXITOSO' AND tp.monto_usd>0) pagos ON true
      LEFT JOIN cosechas.preofertas p ON p.id=ped.preoferta_id
      LEFT JOIN agronomia.variedades_cafe v ON v.id=p.variedad_id
      LEFT JOIN agronomia.fincas f ON f.id=p.finca_id
      LEFT JOIN personas.caficultores caf ON caf.id=p.caficultor_id
      WHERE cnt.broker_destino_id=:broker AND cnt.empresa_exportadora_id=:empresa
      ORDER BY ped.fecha_pedido DESC,ped.id`, { broker: profile.id, empresa: profile.empresa_id });
  }
  async compradores(actor) {
    const profile = await this.perfil(actor);
    return this.rows(`SELECT DISTINCT c.id,c.nombre_empresa,c.pais_destino,c.ciudad,c.direccion_entrega,
      c.telefono_contacto,u.correo_electronico
      FROM personas.compradores_internacionales c
      JOIN acceso.usuarios_sistema u ON u.id=c.usuario_id
      JOIN finanzas.pedidos_internacionales ped ON ped.comprador_id=c.id
      JOIN logistica.contenedores_virtuales cnt ON cnt.id=ped.contenedor_id
      WHERE cnt.broker_destino_id=:broker AND cnt.empresa_exportadora_id=:empresa
      ORDER BY c.nombre_empresa,c.id`, { broker: profile.id, empresa: profile.empresa_id });
  }
}
