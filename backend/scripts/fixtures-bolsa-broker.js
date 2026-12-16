import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import Preoferta from '../modules/preofertas/Preoferta.js';

// Fixture dentro de una transacción exterior reversible; no crea datos permanentes.
export async function bolsaBrokerFixture({db,transaction,profile,service,reference,weight=5000}) {
  const original=(await Preoferta.findByPk(profile.pre,{transaction})).toJSON();delete original.id;
  const pre=await Preoferta.create({...original,codigo_preoferta:'TEST-'+randomUUID().slice(0,12),
    empresa_aliada_asignada_id:profile.empresa,estado:'EN_INSPECCION_CAMPO',tipo_modalidad:'DIRECTA',
    laboratorio_asignado_id:null,motivo_decision:null,fecha_decision:null},{transaction});
  const [techs]=await db.query('SELECT id FROM personas.asistentes_tecnicos WHERE empresa_id=:id AND activo=true LIMIT 1',{replacements:{id:profile.empresa}});
  assert.ok(techs[0],'Se necesita un técnico de la empresa para probar el origen');
  const inspection=randomUUID(),seal=randomUUID(),token=randomUUID(),serial='PX-'+token;
  await db.query(`INSERT INTO cosechas.inspecciones_finca
    (id,preoferta_id,asistente_tecnico_id,fecha_visita,estibas_madera_presentes,lugar_limpio_ventilado,
    empaque_bolsa_hermetica,humedad_pergamino_porcentaje,muestra_comercial_sellada_kg,codigo_precinto_muestra_comercial,fotos_evidencia,resultado_inspeccion)
    VALUES(:id,:pre,:tecnico,:fecha,true,true,true,10.5,:kg,:serial,'[]'::jsonb,'CONFORME')`,
    {replacements:{id:inspection,pre:pre.id,tecnico:techs[0].id,fecha:new Date(Date.now()-7200000),kg:weight/1000,serial}});
  await db.query(`INSERT INTO logistica.inventario_precintos_qr
    (id,empresa_id,asistente_tecnico_id,codigo_lote_fabricacion,codigo_suncho_precinto,token_qr_externo,token_qr_interno,
      url_publica_trazabilidad,estado,tipo_precinto,muestra_destino,muestra_preoferta_id,inspeccion_muestra_id)
    VALUES(:id,:empresa,:tecnico,:lote,:serial,:token,:interno,:url,'VINCULADO_A_MUESTRA','MUESTRA','COMERCIAL',:pre,:inspeccion)`,
    {replacements:{id:seal,empresa:profile.empresa,tecnico:techs[0].id,lote:'TEST-'+randomUUID(),serial,token,interno:randomUUID(),
      url:'https://example.test/trazabilidad/'+token,pre:pre.id,inspeccion:inspection}});
  const [companies]=await db.query('SELECT usuario_id FROM personas.empresas_exportadoras WHERE id=:id',{replacements:{id:profile.empresa}});
  const companyActor={id:companies[0].usuario_id,rol_principal:'EMPRESA_EXPORTADORA'};
  const origin=await service.despacharOrigen(seal,{broker_id:profile.id,empresa_courier:'Courier de prueba',numero_guia_rastreo:reference,
    fecha_despacho:new Date(Date.now()-3600000).toISOString(),peso_gramos:999999},companyActor);
  assert.equal(origin.peso_gramos,weight,'El despacho toma el peso de la inspección, no del navegador');
  return {codigo_qr:'https://example.test/trazabilidad/'+token,token,seal,pre:pre.id,origin,companyActor};
}
