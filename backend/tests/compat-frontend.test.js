import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import requestInput from '../middleware/requestInput.js';
import FincaService from '../modules/fincas/services/FincaService.js';
import LoteCultivoService from '../modules/lotes_cultivo/services/LoteCultivoService.js';
import { InventarioPrecintoQrService } from '../modules/inventario_precintos_qr/services/InventarioPrecintoQrService.js';
import { MuestrasPrecintoService } from '../modules/inventario_precintos_qr/services/MuestrasPrecintoService.js';

test('el cuerpo anterior de finca conserva áreas reales, cero y coordenadas vacías, sin asignar campos internos', async () => {
  const app = express();
  app.use(express.json(), requestInput);
  app.post('/api/fincas', (req,res) => {
    const service = new FincaService({});
    const payload = service.normalize(req.body, true);
    service.validateEdition(payload);
    res.json(payload);
  });
  const response = await request(app).post('/api/fincas').send({ nombre:'Anterior', departamento:'Cauca', municipio:'Popayán', vereda:'Prueba',
    altura:1800, areaCafe:4.5, areaOtrosCultivos:1.2, areaConservacion:1.8, latitud:'', longitud:'',
    id:'forjado', empresa_exportadora_id:'ajena', hash_contrasena:'interno' }).expect(200);
  assert.equal(response.body.area_total_hectareas, 7.5);
  assert.equal(response.body.area_cafe_hectareas, 4.5);
  assert.equal(response.body.latitud, null);
  for (const field of ['id','empresa_exportadora_id','hash_contrasena']) assert.equal(response.body[field], undefined);
  const zero = new FincaService({}).normalize({ area_total_hectareas:10, areaCafe:0, areaOtrosCultivos:0 });
  assert.equal(zero.area_total_hectareas,10); assert.equal(zero.area_cafe_hectareas,0);
});

test('el lote permite omitir campos nuevos o dejarlos vacíos sin reemplazar un cero válido', () => {
  const service = new LoteCultivoService({});
  const payload = service.normalize({ nombreLote:'Lote anterior', numeroArboles:0, tipo_manejo:'', tipo_secado:' ', edad_arboles_anos:'' },true);
  assert.equal(payload.numero_arboles,0);
  for (const field of ['tipo_manejo','tipo_secado','edad_arboles_anos']) assert.equal(payload[field],null);
  assert.equal(service.normalize({nombreLote:'Sin árboles'},true).numero_arboles,undefined);
  assert.equal(service.normalize({nombreLote:'Vacío',numeroArboles:'   '},true).numero_arboles,null);
  for (const numeroArboles of [-1, 1.5, 'desconocido', false]) {
    assert.throws(() => service.normalize({numeroArboles},true), error => error.statusCode === 422);
  }
});

test('los contratos de QR anteriores conservan solamente los campos editables', async () => {
  const app=express(); app.use(express.json(),requestInput);
  app.post('/api/inventario-precintos-qr/lotes',(req,res)=>res.json(req.body));
  app.post('/api/inventario-precintos-qr/vincular-saco',(req,res)=>res.json(req.body));
  const response=await request(app).post('/api/inventario-precintos-qr/lotes').send({cantidad:2,tipo_precinto:'MUESTRA',estado:'VINCULADO_A_MUESTRA',empresa_id:'ajena'}).expect(200);
  assert.deepEqual(response.body,{cantidad:2,tipo_precinto:'MUESTRA'});
  const sack=await request(app).post('/api/inventario-precintos-qr/vincular-saco').send({token_qr_externo:'qr',preoferta_id:'pre',peso_neto_kg:0,qr_interno_canjeado:true}).expect(200);
  assert.equal(sack.body.peso_neto_kg,0);
  assert.equal(sack.body.qr_interno_canjeado,undefined);
});

test('la compatibilidad QR se puede retirar sin afectar el endpoint nuevo', async t => {
  const original=process.env.LEGACY_QR_ENABLED;
  t.after(()=>{if(original===undefined)delete process.env.LEGACY_QR_ENABLED;else process.env.LEGACY_QR_ENABLED=original;});
  process.env.LEGACY_QR_ENABLED='false';
  const service=new InventarioPrecintoQrService({});
  await assert.rejects(service.crearLote({},{}),/actualizarse/);
  await assert.rejects(service.vincularSaco({},{}),/actualizarse/);
  await assert.rejects(service.prepararPreoferta({},{}),/pesos|sacos/);
  const muestras=new MuestrasPrecintoService();
  const legacy={estado:'EN_CUSTODIA_TECNICO',tipo_precinto:'MUESTRA'};
  assert.throws(()=>muestras.validarVinculada(legacy,'pre'),/preoferta/);
  process.env.LEGACY_QR_ENABLED='true';
  assert.doesNotThrow(()=>muestras.validarVinculada(legacy,'pre'));
  assert.throws(()=>muestras.validarVinculada({...legacy,tipo_precinto:'SACO'},'pre'),/sacos/);
});
