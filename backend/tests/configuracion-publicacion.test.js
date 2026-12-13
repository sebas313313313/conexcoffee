import test from 'node:test';
import assert from 'node:assert/strict';
import { commercialConfiguration, validateCommercialInput, commercialWeight } from '../modules/preofertas/services/commercialConfiguration.js';
import { TrmService } from '../services/TrmService.js';
import Workflow from '../modules/preofertas/services/PreofertaWorkflowService.js';
import { sequelize } from '../config/database.js';

const input = { precio_kg_cop: 48000, empaque_kg: 70, instrucciones_empaque: '  Rotular lote  ' };
const trm = { tasa: 4000, fecha: '2026-12-09' };

test('estima excelso con el factor real del laboratorio, sin tratarlo como porcentaje',()=>{
  const result = commercialWeight({peso_pergamino_kg:'880',factor_rendimiento:'88'});
  assert.equal(result.cantidad_kg_configurada,700);
  assert.equal(result.origen_peso_configuracion,'LABORATORIO');
  const fractional = commercialWeight({peso_pergamino_kg:125,factor_rendimiento:94});
  assert.equal(fractional.cantidad_kg_configurada,93.08);
  assert.equal(Math.floor(fractional.cantidad_kg_configurada/35),2);
  assert.equal(Math.round((fractional.cantidad_kg_configurada-70)*100)/100,23.08);
});
test('el peso real de trilla prevalece y no recibe una segunda conversión de rendimiento',()=>{
  const result = commercialWeight({peso_pergamino_kg:880,factor_rendimiento:88,estado_trilla:'consolidado',excelso_trilla_kg:'665.50'});
  assert.equal(result.cantidad_kg_configurada,665.5);
  assert.equal(result.origen_peso_configuracion,'TRILLA');
  assert.equal(commercialWeight({estado_trilla:'consolidado',excelso_trilla_kg:700}).cantidad_kg_configurada,700);
  assert.equal(commercialWeight({peso_pergamino_kg:880,factor_rendimiento:88,estado_trilla:'consolidado',excelso_trilla_kg:null}).cantidad_kg_configurada,null);
});
test('no sustituye un factor ausente o inválido por el peso bruto ni por datos por defecto',()=>{
  for(const factor of [null,'',0,-1,60,1000,'inválido']) {
    assert.equal(commercialWeight({peso_pergamino_kg:880,factor_rendimiento:factor}).cantidad_kg_configurada,null);
  }
  assert.equal(commercialWeight({peso_pergamino_kg:0,factor_rendimiento:88}).cantidad_kg_configurada,null);
});
test('el precio USD se calcula desde COP y la TRM del servidor; no acepta un total enviado por el navegador',()=>{
  const config=commercialConfiguration({...input,precio_kg_usd:1,trm_cop:1,total_usd:1},trm,500);
  assert.equal(config.precio_kg_usd,12);
  assert.equal(config.trm_cop,4000);assert.equal(config.fecha_trm,trm.fecha);
  assert.equal(config.instrucciones_empaque,'Rotular lote');assert.equal(config.cantidad_kg_configurada,500);
  assert.equal(commercialConfiguration({...input,precio_kg_cop:49010},trm,500).precio_kg_usd,12.25);
});
test('rechaza configuraciones incompletas, fracciones de centavo y empaques no admitidos',()=>{
  for(const extra of [{precio_kg_cop:0},{precio_kg_cop:null},{precio_kg_cop:10.123},{empaque_kg:24},{instrucciones_empaque:'x'.repeat(301)}])
    assert.throws(()=>validateCommercialInput({...input,...extra}),error=>error.statusCode===422);
  assert.throws(()=>commercialConfiguration({...input,precio_kg_cop:0.01},trm,500),error=>error.statusCode===422);
  assert.throws(()=>commercialConfiguration(input,trm,0),error=>error.statusCode===422);
});
test('la TRM usa la vigencia colombiana y comparte la consulta concurrente',async()=>{
  let calls=0;
  const service=new TrmService(async url=>{
    calls++;assert.equal(url.hostname,'www.datos.gov.co');
    return {ok:true,json:async()=>[{valor:'4000',unidad:'COP',vigenciadesde:'2026-12-09T00:00:00',vigenciahasta:'2026-12-09T00:00:00'}]};
  },()=>new Date('2026-12-10T02:00:00Z'));
  const [a,b]=await Promise.all([service.current(),service.current()]);
  assert.equal(a.fecha,'2026-12-09');assert.deepEqual(a,b);assert.equal(calls,1);
  await service.current();assert.equal(calls,1);
});
test('no utiliza TRM vencida ni inventa una tasa si falla el proveedor',async()=>{
  for(const response of [{ok:false},{ok:true,json:async()=>[{valor:4000,unidad:'COP',vigenciadesde:'2026-12-08',vigenciahasta:'2026-12-08'}]}]){
    const service=new TrmService(async()=>response,()=>new Date('2026-12-09T12:00:00Z'));
    await assert.rejects(service.current(),error=>error.statusCode===503);
  }
});
test('publicar persiste la configuración y cambia de estado en la misma transacción',async t=>{
  const transaction={};
  t.mock.method(sequelize,'transaction',async work=>work(transaction));
  let stored,updated;
  t.mock.method(sequelize,'query',async(sql,options)=>{
    assert.equal(options.transaction,transaction);
    if(sql.startsWith('SELECT empaque_kg'))return [[]];
    if(sql.startsWith('WITH contexto'))return [[]];
    assert.match(sql,/INSERT INTO cosechas.ofertas_publicadas/);stored=options.replacements;return [[]];
  });
  const service=new Workflow({current:async()=>trm});
  service.deEmpresa=async()=>({pre:{cantidad_kg:500,update:async data=>{updated=data;return data;}}});
  service.snapshots=async()=>[{puede_decidir:true,...commercialWeight({peso_pergamino_kg:500,factor_rendimiento:88})}];
  await service.decidir('pre',{...input,decision:'PUBLICAR',precio_kg_usd:999},{});
  assert.equal(stored.precio_kg_usd,12);assert.equal(stored.empaque_kg,70);assert.equal(stored.precio_kg_cop,48000);
  assert.equal(stored.cantidad_kg_configurada,397.72);
  assert.equal(updated.estado,'OFERTA_PUBLICADA');
  updated=null;
  await assert.rejects(service.decidir('pre',{...input,decision:'PUBLICAR',trm_cop:3999},{}),error=>error.statusCode===422);
  assert.equal(updated,null);
  stored=null;
  service.snapshots=async()=>[{puede_decidir:true,cantidad_kg_configurada:null}];
  await assert.rejects(service.decidir('pre',{...input,decision:'PUBLICAR'},{}),error=>error.statusCode===422 && /factor de rendimiento/.test(error.message));
  assert.equal(stored,null);assert.equal(updated,null);
});
