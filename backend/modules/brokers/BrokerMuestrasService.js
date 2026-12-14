import { randomUUID } from 'node:crypto';
import { sequelize } from '../../config/database.js';
import BrokerPanelService from './BrokerPanelService.js';
import { receptionInput, originDispatchInput, dispatchInput, deliveryInput, validateMuestraDate, invalidMuestra } from './muestrasInput.js';

import { precintoWhere } from '../inventario_precintos_qr/precintoInput.js';

const uuid=value=>{
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value)))throw invalidMuestra('Identificador de muestra inválido');
  return value;
};
const code=prefix=>`${prefix}-${randomUUID().replaceAll('-','').slice(0,16).toUpperCase()}`;
export default class BrokerMuestrasService {
  constructor(db=sequelize,panel=new BrokerPanelService(db)) { this.db=db;this.panel=panel; }
  async rows(sql,replacements,transaction) { return (await this.db.query(sql,{replacements,transaction,logging:false}))[0]; }
  async banco(actor) {
    const profile=await this.panel.perfil(actor);
    return this.rows(`SELECT b.id,b.codigo,b.preoferta_id,p.codigo_preoferta,v.nombre AS variedad,
      q.codigo_suncho_precinto AS precinto_origen,b.peso_recibido_gramos,b.referencia_envio,b.empresa_courier,b.fecha_despacho,b.fecha_recepcion,b.observaciones,
      COALESCE(sum(i.peso_total_gramos),0)::int AS peso_enviado_gramos,
      (b.peso_recibido_gramos-COALESCE(sum(i.peso_total_gramos),0))::int AS saldo_gramos
      FROM logistica.banco_muestras_broker b JOIN cosechas.preofertas p ON p.id=b.preoferta_id
      LEFT JOIN agronomia.variedades_cafe v ON v.id=p.variedad_id
      LEFT JOIN logistica.inventario_precintos_qr q ON q.id=b.precinto_origen_id
      LEFT JOIN logistica.despacho_muestras_items i ON i.banco_id=b.id
      WHERE b.broker_id=:broker AND b.empresa_id=:empresa
      GROUP BY b.id,p.codigo_preoferta,v.nombre,q.codigo_suncho_precinto ORDER BY b.fecha_recepcion DESC,b.id`,{broker:profile.id,empresa:profile.empresa_id});
  }
  async envios(actor) {
    const profile=await this.panel.perfil(actor);
    return this.rows(`SELECT d.id,d.codigo,d.comprador_id,d.nombre_destinatario,d.empresa_destinataria,
      d.correo_destinatario,d.telefono_destinatario,d.pais_destino,d.ciudad_destino,d.direccion_destino,
      d.empresa_courier,d.numero_guia_rastreo,d.fecha_envio,d.observaciones_envio,d.estado,d.fecha_entrega,
      d.recibido_por,d.observaciones_entrega,d.entrega_registrada_en,
      jsonb_agg(jsonb_build_object('banco_id',i.banco_id,'codigo_banco',b.codigo,'preoferta_id',b.preoferta_id,
        'codigo_preoferta',p.codigo_preoferta,'cantidad_paquetes',i.cantidad_paquetes,
        'peso_paquete_gramos',i.peso_paquete_gramos,'peso_total_gramos',i.peso_total_gramos) ORDER BY b.codigo) AS items
      FROM logistica.despachos_muestras_broker d JOIN logistica.despacho_muestras_items i ON i.despacho_id=d.id
      JOIN logistica.banco_muestras_broker b ON b.id=i.banco_id JOIN cosechas.preofertas p ON p.id=b.preoferta_id
      WHERE d.broker_id=:broker AND d.empresa_id=:empresa
      GROUP BY d.id ORDER BY d.fecha_envio DESC,d.id`,{broker:profile.id,empresa:profile.empresa_id});
  }
  async despacharOrigen(precintoId,input,actor) {
    uuid(precintoId);
    if(actor?.rol_principal!=='EMPRESA_EXPORTADORA')throw invalidMuestra('Solo la empresa puede registrar el despacho al broker',403);
    const data=originDispatchInput(input);
    return this.db.transaction(async transaction=>{
      const [company]=await this.rows('SELECT id FROM personas.empresas_exportadoras WHERE usuario_id=:uid FOR SHARE',{uid:actor.id},transaction);
      if(!company)throw invalidMuestra('No hay empresa vinculada a la sesión',403);
      const [seal]=await this.rows(`SELECT q.id,q.muestra_preoferta_id AS preoferta_id,q.tipo_precinto,q.muestra_destino,q.estado,
        i.muestra_comercial_sellada_kg,i.fecha_visita FROM logistica.inventario_precintos_qr q
        JOIN cosechas.inspecciones_finca i ON i.id=q.inspeccion_muestra_id AND i.preoferta_id=q.muestra_preoferta_id
        WHERE q.id=:id AND q.empresa_id=:empresa FOR UPDATE OF q`,{id:precintoId,empresa:company.id},transaction);
      if(!seal || seal.tipo_precinto!=='MUESTRA' || seal.muestra_destino!=='COMERCIAL' || seal.estado!=='VINCULADO_A_MUESTRA') {
        throw invalidMuestra('Selecciona un precinto de muestra comercial vinculada a una inspección de tu empresa');
      }
      const [broker]=await this.rows(`SELECT id FROM personas.brokers WHERE id=:id AND empresa_exportadora_is=:empresa AND activo=true FOR SHARE`,
        {id:data.broker_id,empresa:company.id},transaction);
      if(!broker)throw invalidMuestra('El broker debe estar activo y vinculado a tu empresa',403);
      validateMuestraDate(data.fecha_despacho,'la fecha de despacho',seal.fecha_visita);
      const weight=Math.round(Number(seal.muestra_comercial_sellada_kg)*1000);
      if(!Number.isSafeInteger(weight) || weight<=0 || weight>10000000)throw invalidMuestra('La inspección no tiene un peso de muestra comercial válido');
      const [sent]=await this.rows(`INSERT INTO logistica.envios_granel_broker
        (codigo,precinto_id,preoferta_id,empresa_id,broker_id,peso_gramos,empresa_courier,numero_guia_rastreo,fecha_despacho,creado_por_usuario_id)
        VALUES(:codigo,:precinto,:pre,:empresa,:broker,:peso,:courier,:guia,:fecha,:usuario)
        RETURNING id,codigo,broker_id,peso_gramos,fecha_despacho`,{
        codigo:code('MB'),precinto:seal.id,pre:seal.preoferta_id,empresa:company.id,broker:broker.id,peso:weight,
        courier:data.empresa_courier,guia:data.numero_guia_rastreo,fecha:data.fecha_despacho,usuario:actor.id,
      },transaction);
      return sent;
    });
  }
  async recibir(input,actor) {
    const {codigo_qr}=receptionInput(input);
    const selector=precintoWhere(codigo_qr);
    if(!selector.token_qr_externo)throw invalidMuestra('Escanea el QR externo de la bolsa; el serial escrito no acredita la recepción');
    return this.db.transaction(async transaction=>{
      const profile=await this.panel.perfil(actor,transaction);
      const [origin]=await this.rows(`SELECT e.*,q.codigo_suncho_precinto,p.codigo_preoferta,q.tipo_precinto,q.muestra_destino,q.estado AS estado_precinto
        FROM logistica.envios_granel_broker e JOIN logistica.inventario_precintos_qr q ON q.id=e.precinto_id
        JOIN cosechas.preofertas p ON p.id=e.preoferta_id
        WHERE q.token_qr_externo=:token AND e.broker_id=:broker AND e.empresa_id=:empresa
        FOR UPDATE OF e,q`,{token:selector.token_qr_externo,broker:profile.id,empresa:profile.empresa_id},transaction);
      if(!origin)throw invalidMuestra('El QR no corresponde a una bolsa despachada a tu broker',404);
      if(origin.tipo_precinto!=='MUESTRA' || origin.muestra_destino!=='COMERCIAL' || origin.estado_precinto!=='VINCULADO_A_MUESTRA')throw invalidMuestra('El QR debe corresponder a la muestra comercial precintada');
      if(origin.recibido_en)throw invalidMuestra('Esta bolsa ya fue recibida. El QR no se puede reutilizar',409);
      validateMuestraDate(origin.fecha_despacho,'la fecha de despacho');
      const [created]=await this.rows(`INSERT INTO logistica.banco_muestras_broker
        (codigo,broker_id,empresa_id,preoferta_id,peso_recibido_gramos,referencia_envio,empresa_courier,
        fecha_despacho,fecha_recepcion,recibido_por_usuario_id,precinto_origen_id,envio_origen_id)
        VALUES(:codigo,:broker,:empresa,:pre,:peso,:referencia,:courier,:despacho,clock_timestamp(),:usuario,:precinto,:origen)
        RETURNING id,codigo,peso_recibido_gramos,fecha_recepcion`,{
        codigo:code('BM'),broker:profile.id,empresa:profile.empresa_id,pre:origin.preoferta_id,peso:origin.peso_gramos,
        referencia:origin.numero_guia_rastreo,courier:origin.empresa_courier,despacho:origin.fecha_despacho,
        usuario:actor.id,precinto:origin.precinto_id,origen:origin.id,
      },transaction);
      await this.rows(`UPDATE logistica.envios_granel_broker SET recibido_en=:fecha,recibido_por_usuario_id=:usuario WHERE id=:id`,
        {id:origin.id,fecha:created.fecha_recepcion,usuario:actor.id},transaction);
      return {...created,codigo_preoferta:origin.codigo_preoferta,precinto:origin.codigo_suncho_precinto};
    });
  }
  async enviar(input,actor) {
    const data=dispatchInput(input);
    return this.db.transaction(async transaction=>{
      const profile=await this.panel.perfil(actor,transaction);
      const {destinatario:destination}=data;
      if(destination.comprador_id) {
        const [buyer]=await this.rows(`SELECT c.id FROM personas.compradores_internacionales c
          JOIN finanzas.pedidos_internacionales p ON p.comprador_id=c.id
          JOIN logistica.contenedores_virtuales cnt ON cnt.id=p.contenedor_id
          WHERE c.id=:id AND c.activo=true AND cnt.broker_destino_id=:broker AND cnt.empresa_exportadora_id=:empresa LIMIT 1`,
        {id:destination.comprador_id,broker:profile.id,empresa:profile.empresa_id},transaction);
        if(!buyer)throw invalidMuestra('El comprador seleccionado no está vinculado a tus contenedores',403);
      }
      const ids=data.items.map(item=>item.banco_id).sort();
      const banks=await this.rows(`SELECT id,peso_recibido_gramos,fecha_recepcion FROM logistica.banco_muestras_broker
        WHERE id IN (:ids) AND broker_id=:broker AND empresa_id=:empresa ORDER BY id FOR UPDATE`,
      {ids,broker:profile.id,empresa:profile.empresa_id},transaction);
      if(banks.length!==ids.length)throw invalidMuestra('Alguna muestra no pertenece al banco de tu broker',403);
      const balances=await this.rows(`SELECT banco_id,COALESCE(sum(peso_total_gramos),0)::int AS utilizado
        FROM logistica.despacho_muestras_items WHERE banco_id IN (:ids) GROUP BY banco_id`,{ids},transaction);
      for(const item of data.items) {
        const bank=banks.find(row=>row.id===item.banco_id);
        validateMuestraDate(data.fecha_envio,'la fecha de envío',bank.fecha_recepcion);
        const used=Number(balances.find(row=>row.banco_id===item.banco_id)?.utilizado || 0);
        if(item.cantidad_paquetes*item.peso_paquete_gramos>Number(bank.peso_recibido_gramos)-used) {
          throw invalidMuestra('La cantidad de paquetes supera el saldo disponible de una muestra',409);
        }
      }
      const id=randomUUID();
      const [created]=await this.rows(`INSERT INTO logistica.despachos_muestras_broker
        (id,codigo,broker_id,empresa_id,comprador_id,nombre_destinatario,empresa_destinataria,correo_destinatario,
        telefono_destinatario,pais_destino,ciudad_destino,direccion_destino,empresa_courier,numero_guia_rastreo,
        fecha_envio,usuario_envio_id,observaciones_envio)
        VALUES(:id,:codigo,:broker,:empresa,:comprador,:nombre,:empresaDestino,:correo,:telefono,:pais,:ciudad,:direccion,
          :courier,:guia,:fecha,:usuario,:notas) RETURNING id,codigo,estado,fecha_envio`,{
        id,codigo:code('EM'),broker:profile.id,empresa:profile.empresa_id,comprador:destination.comprador_id || null,
        nombre:destination.nombre,empresaDestino:destination.empresa || null,correo:destination.correo || null,
        telefono:destination.telefono || null,pais:destination.pais,ciudad:destination.ciudad,direccion:destination.direccion,
        courier:data.empresa_courier,guia:data.numero_guia_rastreo,fecha:data.fecha_envio,usuario:actor.id,notas:data.observaciones || null,
      },transaction);
      for(const item of data.items) {
        await this.rows(`INSERT INTO logistica.despacho_muestras_items(despacho_id,banco_id,cantidad_paquetes,peso_paquete_gramos)
          VALUES(:envio,:banco,:cantidad,:peso)`,{envio:id,banco:item.banco_id,cantidad:item.cantidad_paquetes,peso:item.peso_paquete_gramos},transaction);
      }
      return created;
    });
  }
  async entregar(id,input,actor) {
    uuid(id);
    const data=deliveryInput(input);
    return this.db.transaction(async transaction=>{
      const profile=await this.panel.perfil(actor,transaction);
      const [shipment]=await this.rows(`SELECT id,estado,fecha_envio FROM logistica.despachos_muestras_broker
        WHERE id=:id AND broker_id=:broker AND empresa_id=:empresa FOR UPDATE`,
      {id,broker:profile.id,empresa:profile.empresa_id},transaction);
      if(!shipment)throw invalidMuestra('El envío no pertenece a tu broker',404);
      if(shipment.estado!=='ENVIADO')throw invalidMuestra('La entrega ya fue registrada y no se puede sobrescribir',409);
      validateMuestraDate(data.fecha_entrega,'la fecha de entrega',shipment.fecha_envio);
      const [saved]=await this.rows(`UPDATE logistica.despachos_muestras_broker SET estado='ENTREGADO',
        fecha_entrega=:fecha,recibido_por=:nombre,usuario_entrega_id=:usuario,observaciones_entrega=:notas,entrega_registrada_en=now()
        WHERE id=:id RETURNING id,codigo,estado,fecha_entrega,recibido_por`,
      {id,fecha:data.fecha_entrega,nombre:data.recibido_por,usuario:actor.id,notas:data.observaciones || null},transaction);
      return saved;
    });
  }
}
