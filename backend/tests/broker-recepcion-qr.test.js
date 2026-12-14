import test from 'node:test';
import assert from 'node:assert/strict';
import BrokerMuestrasService from '../modules/brokers/BrokerMuestrasService.js';
import { originDispatchInput } from '../modules/brokers/muestrasInput.js';
import { requestFields } from '../middleware/requestContracts.js';

const id='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const actor={id,rol_principal:'EMPRESA_EXPORTADORA'},past=new Date(Date.now()-3600000).toISOString();
const payload={broker_id:other,empresa_courier:'Courier real',numero_guia_rastreo:'GUIA-REAL',fecha_despacho:past};
test('la empresa vincula precinto comercial y broker propio; el peso proviene de la inspección',async()=>{
  let kind='COMERCIAL',broker=true;
  const db={transaction:async fn=>fn({}),query:async(sql,options)=>{
    if(sql.includes('FROM personas.empresas_exportadoras'))return [[{id}]];
    if(sql.includes('FROM logistica.inventario_precintos_qr'))return [[{id,preoferta_id:id,tipo_precinto:'MUESTRA',muestra_destino:kind,
      estado:'VINCULADO_A_MUESTRA',muestra_comercial_sellada_kg:'5.00',fecha_visita:new Date(Date.now()-7200000)}]];
    if(sql.includes('FROM personas.brokers')){assert.equal(options.replacements.empresa,id);return [broker?[{id:other}]:[]];}
    assert.equal(options.replacements.peso,5000);assert.equal(options.replacements.usuario,actor.id);return [[{id,peso_gramos:5000}]];
  }};
  const service=new BrokerMuestrasService(db);
  assert.equal((await service.despacharOrigen(id,{...payload,peso_gramos:99999},actor)).peso_gramos,5000);
  kind='LABORATORIO';await assert.rejects(service.despacharOrigen(id,payload,actor),e=>e.statusCode===422);
  kind='COMERCIAL';broker=false;await assert.rejects(service.despacharOrigen(id,payload,actor),e=>e.statusCode===403);
  await assert.rejects(service.despacharOrigen(id,payload,{...actor,rol_principal:'BROKER'}),e=>e.statusCode===403);
});
test('los contratos no admiten datos manuales de recepción ni campos internos en el despacho',()=>{
  assert.deepEqual(requestFields('POST','/api/broker-panel/muestras/recepciones'),['codigo_qr']);
  assert.deepEqual(requestFields('POST','/api/inventario-precintos-qr/'+id+'/despacho-broker'),['broker_id','empresa_courier','numero_guia_rastreo','fecha_despacho']);
  assert.equal(originDispatchInput({...payload,precinto_id:id,peso_gramos:999}).peso_gramos,undefined);
});
