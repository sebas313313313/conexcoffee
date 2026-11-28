import LogisticaService, { validateLoad, trillaState } from './LogisticaService.js';
import { randomUUID } from 'node:crypto';
import { DomainError } from '../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../utils/errorCatalog.js';
import { sameDestination } from '../preofertas/services/OfertasPublicasService.js';

const fail=(message,status=422)=>new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,message,null,status);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idOf=(id)=>{if(!UUID.test(String(id)))throw fail('Identificador inválido');return id;};
const editable='ABIERTO_RECOLECCION';
const states=['ABIERTO_RECOLECCION','LLENO_CERRADO','EN_PREPARACION_PUERTO','ZARPADO_EN_TRANSITO','EN_PUERTO_DESTINO','EN_BODEGA_BROKER','LIQUIDADO_FINALIZADO'];

export default class ContenedorService extends LogisticaService {
  async owned(id,actor,tx) {
    const row=await this.repo.one('SELECT * FROM logistica.contenedores_virtuales WHERE id=:id FOR UPDATE',{id:idOf(id)},tx);
    if(!row)throw fail('El contenedor no existe',404);
    if(actor?.userRole!=='ADMINISTRADOR' && row.empresa_exportadora_id!==await this.empresa(actor,tx))throw fail('El contenedor no pertenece a tu empresa',403);
    return row;
  }

  async decorate(rows,tx) {
    if(!rows.length)return [];
    const assignments=await this.repo.rows(`SELECT a.*,p.codigo_preoferta AS codigo,p.estado AS estado_preoferta,v.nombre AS variedad,
      t.estado AS estado_trilla,t.evaluacion_id,e.id AS informe_id,e.es_conforme
      FROM (SELECT preoferta_id,contenedor_id,trilla_id,peso_kg,empaque_kg,fecha_asignacion,NULL::uuid AS pedido_id FROM logistica.contenedor_ofertas
        UNION ALL SELECT preoferta_id,contenedor_id,trilla_id,peso_kg,empaque_kg,fecha_asignacion,pedido_id FROM logistica.contenedor_pedidos) a JOIN cosechas.preofertas p ON p.id=a.preoferta_id
      JOIN cosechas.trillas t ON t.id=a.trilla_id LEFT JOIN agronomia.variedades_cafe v ON v.id=p.variedad_id
      LEFT JOIN LATERAL (SELECT ef.id,ef.es_conforme FROM calidad.evaluaciones_fisicas ef WHERE ef.trilla_id=t.id
        AND ef.etapa='FASE_2_TRILLADORA_DESTINO' AND ef.fecha_analisis>=t.fecha_recepcion
        AND ef.laboratorio_id=t.laboratorio_id ORDER BY ef.fecha_creacion DESC,ef.id DESC LIMIT 1) e ON true
      WHERE a.contenedor_id IN (:ids) ORDER BY a.fecha_asignacion,a.preoferta_id`,{ids:rows.map(r=>r.id)},tx);
    const brokers=await this.repo.rows('SELECT id,nombre_empresa FROM personas.brokers WHERE id IN (:ids)',{ids:[...new Set(rows.map(r=>r.broker_destino_id))]},tx);
    return rows.map(row=>{
      const items=assignments.filter(a=>a.contenedor_id===row.id);
      const ofertas=items.map(a=>({id:a.pedido_id||a.preoferta_id,preoferta_id:a.preoferta_id,pedido_id:a.pedido_id,codigo:a.codigo,variedad:a.variedad,peso_kg:Number(a.peso_kg),
        empaqueKg:a.empaque_kg,sacos:Math.floor(Number(a.peso_kg)/a.empaque_kg),
        saco_parcial_kg:Number((Number(a.peso_kg)%a.empaque_kg).toFixed(2)),trilla_id:a.trilla_id}));
      return {...row,broker_nombre:brokers.find(b=>b.id===row.broker_destino_id)?.nombre_empresa,
        kilos_carga:Number(ofertas.reduce((sum,o)=>sum+o.peso_kg,0).toFixed(2)),ofertas_asignadas:ofertas,
        alerta_calidad:items.some(a=>!['OFERTA_PUBLICADA','CONTRATADA'].includes(a.estado_preoferta)||trillaState(a)!=='consolidado')};
    });
  }

  async list(query={},actor=null) {
    const params={},where=[];
    if(actor?.userRole==='EMPRESA_EXPORTADORA'){params.empresa=await this.empresa(actor);where.push('empresa_exportadora_id=:empresa');}
    else if(actor?.userRole==='BROKER'){
      const profile=await this.repo.one('SELECT id FROM personas.brokers WHERE usuario_id=:uid',{uid:actor.userId});
      if(!profile)return {data:[],meta:{page:1,limit:20,totalRecords:0,totalPages:0}};
      params.broker=profile.id;where.push('broker_destino_id=:broker');
    }else if(actor?.userRole!=='ADMINISTRADOR')where.push('publicado=true');
    if(query.empresa_exportadora_id && actor?.userRole!=='EMPRESA_EXPORTADORA'){
      params.empresaFiltro=idOf(query.empresa_exportadora_id);where.push('empresa_exportadora_id=:empresaFiltro');
    }
    if(query.id){params.ids=(Array.isArray(query.id)?query.id:[query.id]).map(idOf);where.push('id IN (:ids)');}
    if(query.estado){if(!states.includes(query.estado))throw fail('Estado logístico inválido');params.estado=query.estado;where.push('estado=:estado');}
    if(query.disponibles)where.push("estado='ABIERTO_RECOLECCION' AND publicado=true");
    const page=Math.max(1,Number.parseInt(query.page)||1),limit=Math.min(100,Math.max(1,Number.parseInt(query.limit)||20));
    const clause=where.length?'WHERE '+where.join(' AND '):'';
    const count=await this.repo.one(`SELECT COUNT(*)::int AS total FROM logistica.contenedores_virtuales ${clause}`,params);
    const rows=await this.repo.rows(`SELECT * FROM logistica.contenedores_virtuales ${clause} ORDER BY fecha_creacion DESC,id LIMIT :limit OFFSET :offset`,{...params,limit,offset:(page-1)*limit});
    return {data:await this.decorate(rows),meta:{page,limit,totalRecords:count.total,totalPages:Math.ceil(count.total/limit)}};
  }

  async detail(id,actor) {
    const result=await this.list({id,limit:1},actor);
    if(!result.data.length)throw fail('Contenedor no disponible',404);
    return result.data[0];
  }

  clean(input,original={}) {
    const value=(key,alias)=>input[key]??input[alias]??original[key];
    const destination=String(value('pais_destino','paisDestino')||'');
    const destinationParts=destination.match(/^(.+?)\s*\(Puerto\s+(?:de\s+)?(.+?)\)$/i);
    const origin=String(value('puerto_embarque_colombia','pais_origen')||'Buenaventura');
    const originParts=origin.match(/^Colombia\s*\(Puerto\s+(.+?)\)$/i);
    const out={
      codigo_contenedor:value('codigo_contenedor','codigo'),broker_destino_id:value('broker_destino_id','brokerId'),
      pais_destino:destinationParts?.[1]||destination,puerto_embarque_colombia:originParts?.[1]||origin,
      puerto_destino:input.puerto_destino??input.ciudad_destino??destinationParts?.[2]??original.puerto_destino??destination,
      capacidad_total_kg:Number(value('capacidad_total_kg','totalKg')),
      fecha_apertura:value('fecha_apertura','fecha_apertura'),
      fecha_cierre_reservas:value('fecha_cierre_reservas','fecha_cierre_estimada'),
      fecha_estimada_zarpe:value('fecha_estimada_zarpe','fecha_envio'),
      fecha_estimada_arribo:value('fecha_estimada_arribo','fecha_entrega_estimada')||null,
    };
    const labels={codigo_contenedor:'el código del contenedor',pais_destino:'el país de destino',puerto_embarque_colombia:'el puerto de embarque',puerto_destino:'el puerto de destino'};
    for(const [field,max] of Object.entries({codigo_contenedor:30,pais_destino:60,puerto_embarque_colombia:50,puerto_destino:50})){
      out[field]=String(out[field]||'').trim();if(!out[field]||out[field].length>max)throw fail(`Completa ${labels[field]} (máximo ${max} caracteres)`);
    }
    idOf(out.broker_destino_id);
    if(!Number.isFinite(out.capacidad_total_kg)||out.capacidad_total_kg<=0||out.capacidad_total_kg>99999999)throw fail('La capacidad debe ser mayor que cero');
    for(const field of ['fecha_apertura','fecha_cierre_reservas','fecha_estimada_zarpe','fecha_estimada_arribo']){
      if(field==='fecha_estimada_arribo'&&!out[field])continue;
      if(!out[field]||!Number.isFinite(Date.parse(out[field])))throw fail('Completa las fechas del contenedor');
      out[field]=new Date(out[field]).toISOString().slice(0,10);
    }
    if(out.fecha_cierre_reservas<out.fecha_apertura||out.fecha_estimada_zarpe<out.fecha_cierre_reservas||
      (out.fecha_estimada_arribo&&out.fecha_estimada_arribo<out.fecha_estimada_zarpe))throw fail('Las fechas deben seguir el orden apertura, cierre, envío y entrega');
    return out;
  }
  async validateBroker(id,empresa,tx){
    const broker=await this.repo.one('SELECT id FROM personas.brokers WHERE id=:id AND empresa_exportadora_is=:empresa AND activo=true',{id,empresa},tx);
    if(!broker)throw fail('Selecciona un broker activo vinculado a tu empresa');
  }

  async create(input,actor) {
    const data=this.clean(input);
    return this.repo.transaction(async(tx)=>{
      const empresa=actor?.userRole==='ADMINISTRADOR'?idOf(input.empresa_exportadora_id):await this.empresa(actor,tx);
      await this.validateBroker(data.broker_destino_id,empresa,tx);
      const row=await this.repo.one(`INSERT INTO logistica.contenedores_virtuales
        (id,codigo_contenedor,empresa_exportadora_id,broker_destino_id,pais_destino,puerto_embarque_colombia,puerto_destino,capacidad_total_kg,
         kilos_reservados,kilos_carga,publicado,fecha_apertura,fecha_cierre_reservas,fecha_estimada_zarpe,fecha_estimada_arribo)
        VALUES(:id,:codigo_contenedor,:empresa,:broker_destino_id,:pais_destino,:puerto_embarque_colombia,:puerto_destino,:capacidad_total_kg,
          0,0,false,:fecha_apertura,:fecha_cierre_reservas,:fecha_estimada_zarpe,:fecha_estimada_arribo) RETURNING *`,{...data,id:randomUUID(),empresa},tx);
      return (await this.decorate([row],tx))[0];
    });
  }
  async update(id,input,actor) {
    return this.repo.transaction(async(tx)=>{
      const original=await this.owned(id,actor,tx);
      if(![editable,'LLENO_CERRADO','EN_PREPARACION_PUERTO'].includes(original.estado))throw fail('No se puede editar un contenedor que ya fue despachado');
      const data=this.clean(input,original);
      const orders=await this.repo.rows('SELECT pais_destino,puerto_destino FROM finanzas.pedidos_internacionales WHERE contenedor_id=:id AND pais_destino IS NOT NULL',{id},tx);
      if(orders.some(order=>!sameDestination(data.pais_destino,order.pais_destino)||!sameDestination(data.puerto_destino,order.puerto_destino)))throw fail('No se puede cambiar el destino de un contenedor con pedidos de otro país o puerto');
      const [snapshot]=await this.decorate([original],tx);
      validateLoad(data.capacidad_total_kg,snapshot.kilos_carga,[]);
      await this.validateBroker(data.broker_destino_id,original.empresa_exportadora_id,tx);
      let publicado=original.publicado;
      if(input.publicado!==undefined){if(typeof input.publicado!=='boolean')throw fail('Publicación inválida');publicado=input.publicado;}
      else if(['Publicado','Oculto'].includes(input.estado))publicado=input.estado==='Publicado';
      if(publicado&&(!snapshot.ofertas_asignadas.length||snapshot.alerta_calidad))throw fail('Carga café trillado con calidad aprobada antes de publicar el contenedor');
      const row=await this.repo.one(`UPDATE logistica.contenedores_virtuales SET codigo_contenedor=:codigo_contenedor,broker_destino_id=:broker_destino_id,
        pais_destino=:pais_destino,puerto_embarque_colombia=:puerto_embarque_colombia,puerto_destino=:puerto_destino,capacidad_total_kg=:capacidad_total_kg,
        fecha_apertura=:fecha_apertura,fecha_cierre_reservas=:fecha_cierre_reservas,fecha_estimada_zarpe=:fecha_estimada_zarpe,
        fecha_estimada_arribo=:fecha_estimada_arribo,publicado=:publicado WHERE id=:id RETURNING *`,{...data,id,publicado},tx);
      return (await this.decorate([row],tx))[0];
    });
  }

  async assign(id,preIds,actor) {
    if(!Array.isArray(preIds)||!preIds.length||preIds.length>100||new Set(preIds).size!==preIds.length)throw fail('Selecciona entre 1 y 100 ofertas distintas');
    preIds=preIds.map(idOf).sort();
    return this.repo.transaction(async(tx)=>{
      const container=await this.owned(id,actor,tx);
      if(container.estado!==editable)throw fail('Reabre la carga del contenedor antes de asignar ofertas');
      const operations=[];
      for(const pedidoId of preIds){
        const order=await this.repo.one(`SELECT * FROM finanzas.pedidos_internacionales WHERE id=:id FOR UPDATE`,{id:pedidoId},tx);
        if(!order||!order.pais_destino||['CANCELADO','REEMBOLSADO','LOTE_SUSTITUIDO'].includes(order.estado))throw fail('Selecciona un pedido de compra activo');
        if(order.contenedor_id)throw fail('El pedido ya tiene contenedor',409);
        if(!sameDestination(container.pais_destino,order.pais_destino)||!sameDestination(container.puerto_destino,order.puerto_destino))throw fail('El país y puerto del contenedor deben coincidir con el destino del pedido');
        const preId=order.preoferta_id;
        await this.preoferta(preId,container.empresa_exportadora_id,tx);
        const operation=await this.repo.one('SELECT * FROM cosechas.trillas WHERE preoferta_id=:id FOR UPDATE',{id:preId},tx);
        if(!operation)throw fail('La oferta aún no tiene trilla terminada');
        const row=(await this.trillas(actor,tx,preId,container.empresa_exportadora_id))[0];
        if(!row||row.estado!=='consolidado'||Number(row.excelso_kg)<=0)throw fail('Solo pueden asignarse ofertas aceptadas y con la trilla consolidada');
        if(row.contenedor_id)throw fail('La oferta tiene una asignación anterior que debe revisarse',409);
        if(Number(order.total_kilos)!==Number(order.cantidad_unidades)*Number(operation.empaque_kg))throw fail('El empaque del pedido no coincide con la trilla');
        const assigned=await this.repo.one('SELECT COALESCE(SUM(peso_kg),0) AS total FROM logistica.contenedor_pedidos WHERE preoferta_id=:id',{id:preId},tx);
        const batch=operations.filter(item=>item.preoferta_id===preId).reduce((sum,item)=>sum+item.excelso_kg,0);
        if(Number(assigned.total)+batch+Number(order.total_kilos)>Number(operation.excelso_kg))throw fail('La carga supera el excelso disponible de esta oferta',409);
        operations.push({...operation,pedido_id:order.id,excelso_kg:Number(order.total_kilos)});
      }
      const [snapshot]=await this.decorate([container],tx);
      validateLoad(container.capacidad_total_kg,snapshot.kilos_carga,operations.map(t=>t.excelso_kg));
      for(const operation of operations){
        await this.repo.rows(`INSERT INTO logistica.contenedor_pedidos(pedido_id,preoferta_id,contenedor_id,trilla_id,peso_kg,empaque_kg)
          VALUES(:pedido,:pre,:container,:trilla,:weight,:pack)`,{pedido:operation.pedido_id,pre:operation.preoferta_id,container:id,trilla:operation.id,weight:operation.excelso_kg,pack:operation.empaque_kg},tx);
        await this.repo.rows('UPDATE finanzas.pedidos_internacionales SET contenedor_id=:container WHERE id=:pedido',{container:id,pedido:operation.pedido_id},tx);
      }
      await this.syncWeight(id,tx);
      return (await this.decorate([container],tx))[0];
    });
  }
  async syncWeight(id,tx){await this.repo.rows(`UPDATE logistica.contenedores_virtuales SET kilos_carga=
    COALESCE((SELECT SUM(peso_kg) FROM logistica.contenedor_ofertas WHERE contenedor_id=:id),0)+COALESCE((SELECT SUM(peso_kg) FROM logistica.contenedor_pedidos WHERE contenedor_id=:id),0),
    publicado=CASE WHEN EXISTS(SELECT 1 FROM logistica.contenedor_ofertas WHERE contenedor_id=:id) OR EXISTS(SELECT 1 FROM logistica.contenedor_pedidos WHERE contenedor_id=:id) THEN publicado ELSE false END WHERE id=:id`,{id},tx);}
  async remove(id,preId,actor){
    return this.repo.transaction(async(tx)=>{
      const row=await this.owned(id,actor,tx);
      if(row.estado!==editable)throw fail('Solo se puede retirar café mientras la carga esté abierta');
      const allocated=await this.repo.one('SELECT pedido_id FROM logistica.contenedor_pedidos WHERE contenedor_id=:id AND pedido_id=:pedido',{id,pedido:idOf(preId)},tx);
      if(allocated){
        await this.repo.rows('DELETE FROM logistica.contenedor_pedidos WHERE pedido_id=:pedido',{pedido:preId},tx);
        await this.repo.rows('UPDATE finanzas.pedidos_internacionales SET contenedor_id=NULL WHERE id=:pedido',{pedido:preId},tx);
        await this.syncWeight(id,tx);
        return (await this.decorate([row],tx))[0];
      }
      const sold=await this.repo.one("SELECT id FROM finanzas.pedidos_internacionales WHERE contenedor_id=:id AND preoferta_id=:pre AND estado NOT IN ('CANCELADO','REEMBOLSADO','LOTE_SUSTITUIDO') LIMIT 1",{id,pre:idOf(preId)},tx);
      if(sold)throw fail('Esta oferta tiene pedidos activos y no puede retirarse');
      const removed=await this.repo.one('DELETE FROM logistica.contenedor_ofertas WHERE contenedor_id=:id AND preoferta_id=:pre RETURNING preoferta_id',{id,pre:preId},tx);
      if(!removed)throw fail('La oferta no está asignada al contenedor',404);
      await this.syncWeight(id,tx);
      return (await this.decorate([await this.repo.one('SELECT * FROM logistica.contenedores_virtuales WHERE id=:id',{id},tx)],tx))[0];
    });
  }
  async changeState(id,state,actor){
    return this.repo.transaction(async(tx)=>{
      const row=await this.owned(id,actor,tx);
      const transitions={ABIERTO_RECOLECCION:['LLENO_CERRADO'],LLENO_CERRADO:['ABIERTO_RECOLECCION','EN_PREPARACION_PUERTO'],EN_PREPARACION_PUERTO:['LLENO_CERRADO']};
      if(!transitions[row.estado]?.includes(state))throw fail('Transición de estado no permitida');
      const [snapshot]=await this.decorate([row],tx);
      if(!snapshot.ofertas_asignadas.length||snapshot.alerta_calidad)throw fail('El contenedor debe tener café trillado y aprobado');
      await this.repo.rows('UPDATE logistica.contenedores_virtuales SET estado=:state WHERE id=:id',{id,state},tx);
      return {...snapshot,estado:state};
    });
  }
  async destroy(id,actor){
    return this.repo.transaction(async(tx)=>{
      const row=await this.owned(id,actor,tx);
      const [snapshot]=await this.decorate([row],tx);
      if(row.estado!==editable||row.publicado||snapshot.ofertas_asignadas.length)throw fail('Solo puede eliminarse un contenedor vacío, oculto y con carga abierta');
      const orders=await this.repo.one('SELECT id FROM finanzas.pedidos_internacionales WHERE contenedor_id=:id LIMIT 1',{id},tx);
      if(orders)throw fail('El contenedor tiene historial de pedidos y no puede eliminarse');
      await this.repo.rows('DELETE FROM logistica.contenedores_virtuales WHERE id=:id',{id},tx);
      return {eliminado:true,id};
    });
  }
  async authorizeSailing(id,bl,actor){
    if(!String(bl||'').trim())throw fail('Indica el número de BL marítimo');
    return this.repo.transaction(async(tx)=>{
      const row=await this.owned(id,actor,tx);
      if(row.estado!=='EN_PREPARACION_PUERTO')throw fail('El contenedor debe estar en preparación de puerto');
      const [snapshot]=await this.decorate([row],tx);
      if(!snapshot.ofertas_asignadas.length||snapshot.alerta_calidad)throw fail('Hay carga pendiente de aprobación');
      const pending=await this.repo.one("SELECT id FROM finanzas.pedidos_internacionales WHERE contenedor_id=:id AND estado NOT IN ('PAGADO_TOTAL_AUTORIZADO','CANCELADO','REEMBOLSADO','LOTE_SUSTITUIDO') LIMIT 1",{id},tx);
      if(pending)throw fail('Hay pedidos pendientes de pago total');
      const updated=await this.repo.one("UPDATE logistica.contenedores_virtuales SET estado='ZARPADO_EN_TRANSITO',numero_bl_maritimo=:bl,fecha_real_zarpe=now() WHERE id=:id RETURNING *",{id,bl:String(bl).trim()},tx);
      return (await this.decorate([updated],tx))[0];
    });
  }
}
