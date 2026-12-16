import Joi from 'joi';
import BrokerPanelService from './BrokerPanelService.js';
import { DomainError } from '../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../utils/errorCatalog.js';
import { validateMuestraDate } from './muestrasInput.js';

const fail = (message, status=422) => new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,message,null,status);
const text = max => Joi.string().trim().min(1).max(max).required();
const notes = Joi.string().trim().max(2000).allow('',null);
export function pedidoMovimientoInput(input={}, entrega=false) {
  const {empresa_courier,numero_guia_rastreo,destinatario,direccion_entrega,ciudad,pais,fecha_envio,
    observaciones_envio,fecha_entrega,recibido_por,observaciones_entrega}=input;
  const schema=entrega ? Joi.object({fecha_entrega:Joi.string().isoDate().required(),recibido_por:text(150),observaciones_entrega:notes})
    : Joi.object({empresa_courier:text(100),numero_guia_rastreo:text(100),destinatario:text(150),direccion_entrega:text(400),
      ciudad:text(100),pais:text(80),fecha_envio:Joi.string().isoDate().required(),observaciones_envio:notes});
  const dto=entrega ? {fecha_entrega,recibido_por,observaciones_entrega}
    : {empresa_courier,numero_guia_rastreo,destinatario,direccion_entrega,ciudad,pais,fecha_envio,observaciones_envio};
  const {value,error}=schema.validate(dto,{abortEarly:false});
  if(error)throw fail(`Revisa los datos del pedido: ${error.details.map(item=>item.path.join('.')).join(', ')}`);
  return value;
}

export default class BrokerPedidosService extends BrokerPanelService {
  async movimiento(id,input,actor,entrega=false) {
    if(Joi.string().uuid().required().validate(id).error)throw fail('Identificador de pedido inválido');
    const dto=pedidoMovimientoInput(input,entrega);
    return this.db.transaction(async transaction => {
      const profile=await this.perfil(actor,transaction);
      // Bloquea pedido y asignación para serializar dobles clics y reasignaciones.
      const [pedido]=await this.rows(`SELECT ped.id,ped.estado,ped.fecha_pedido,ped.monto_total_usd
        FROM finanzas.pedidos_internacionales ped
        JOIN logistica.contenedores_virtuales cnt ON cnt.id=ped.contenedor_id
        WHERE ped.id=:id AND cnt.broker_destino_id=:broker AND cnt.empresa_exportadora_id=:empresa
        FOR UPDATE OF ped,cnt`,{id,broker:profile.id,empresa:profile.empresa_id},transaction);
      if(!pedido)throw fail('Este pedido no está asignado a tu broker',404);
      if(['CANCELADO','REEMBOLSADO','LOTE_SUSTITUIDO'].includes(pedido.estado))throw fail('El pedido está cancelado, reembolsado o sustituido',409);
      const [envio]=await this.rows('SELECT * FROM logistica.entregas_pedidos_broker WHERE pedido_id=:id FOR UPDATE',{id},transaction);
      if(entrega) {
        if(!envio)throw fail('Primero registra el envío del pedido',409);
        if(envio.estado==='ENTREGADO')throw fail('La entrega de este pedido ya fue registrada',409);
        validateMuestraDate(dto.fecha_entrega,'la fecha de entrega',envio.fecha_envio);
        const [pago]=await this.rows(`SELECT (COALESCE(SUM(monto_usd),0)>=:total::numeric AND :total::numeric>0) AS completo
          FROM finanzas.transacciones_pagos WHERE pedido_id=:id AND estado_pago='EXITOSO' AND monto_usd>0`,
          {id,total:pedido.monto_total_usd},transaction);
        if(!pago?.completo)throw fail('No se puede entregar el café: falta pagar el saldo del pedido',409);
        const [result]=await this.rows(`UPDATE logistica.entregas_pedidos_broker SET estado='ENTREGADO',
          fecha_entrega=:fecha_entrega,recibido_por=:recibido_por,observaciones_entrega=:observaciones_entrega,
          entregado_por=:usuario,entrega_registrada_en=clock_timestamp() WHERE pedido_id=:id RETURNING *`,
          {id,fecha_entrega:dto.fecha_entrega,recibido_por:dto.recibido_por,observaciones_entrega:dto.observaciones_entrega||null,usuario:actor.id},transaction);
        return result;
      }
      if(envio)throw fail('Este pedido ya tiene un envío registrado',409);
      validateMuestraDate(dto.fecha_envio,'la fecha de envío',pedido.fecha_pedido);
      const [result]=await this.rows(`INSERT INTO logistica.entregas_pedidos_broker
        (pedido_id,broker_id,empresa_id,empresa_courier,numero_guia_rastreo,destinatario,direccion_entrega,ciudad,pais,fecha_envio,observaciones_envio,enviado_por)
        VALUES (:id,:broker,:empresa,:empresa_courier,:numero_guia_rastreo,:destinatario,:direccion_entrega,:ciudad,:pais,:fecha_envio,:observaciones_envio,:usuario) RETURNING *`,
        {id,broker:profile.id,empresa:profile.empresa_id,empresa_courier:dto.empresa_courier,numero_guia_rastreo:dto.numero_guia_rastreo,
          destinatario:dto.destinatario,direccion_entrega:dto.direccion_entrega,ciudad:dto.ciudad,pais:dto.pais,
          fecha_envio:dto.fecha_envio,observaciones_envio:dto.observaciones_envio||null,usuario:actor.id},transaction);
      return result;
    });
  }
}
