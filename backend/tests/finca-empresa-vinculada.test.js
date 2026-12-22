import test from 'node:test';
import assert from 'node:assert/strict';
import FincaService from '../modules/fincas/services/FincaService.js';
import { sequelize } from '../config/database.js';

const own = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const actor = { userId: 'usuario-vinculado', userRole: 'CAFICULTOR' };

test('crear finca usa el caficultor de sesión y su empresa aunque el cliente envíe otra asociación', async t => {
  let stored;
  t.mock.method(sequelize, 'query', async (sql, options) => {
    if (sql.includes('WHERE usuario_id')) {
      assert.equal(options.replacements.uid, actor.userId);
      return [[{ id: own }]];
    }
    assert.deepEqual(options.replacements.ids, [own]);
    return [[{ caficultor_id: own, empresa_exportadora_id: 'empresa-real', empresa_nombre: 'Empresa vinculada real' }]];
  });
  const service = new FincaService({ create: async payload => { stored = payload; return { toJSON: () => ({ ...payload, id: 'finca' }) }; } });
  const result = await service.create({ nombre: 'Finca de prueba', caficultor_id: other, area_total_hectareas: 10,
    asociacion: 'Empresa inventada', empresa_nombre: 'Otra', empresa_exportadora_id: 'otra', historia_familiar: 'Historia propia' }, actor);
  assert.equal(stored.caficultor_id, own);
  assert.equal(stored.area_total_hectareas, 10);
  assert.equal(stored.area_cafe_hectareas, undefined);
  assert.equal(stored.asociacion, undefined);
  assert.equal(stored.empresa_exportadora_id, undefined);
  assert.equal(stored.historia_familiar, 'Historia propia');
  assert.equal(result.empresa_nombre, 'Empresa vinculada real');
});

test('el perfil sin empresa devuelve un estado explícito y nunca una asociación ficticia', async t => {
  t.mock.method(sequelize, 'query', async () => [[]]);
  const service = new FincaService({});
  assert.deepEqual(await service.empresaVinculada(actor), []);
  const [result] = await service.conEmpresa([{ id: 'finca', caficultor_id: own }]);
  assert.equal(result.empresa_nombre, null);
  assert.equal(result.empresa_exportadora_id, null);
  assert.equal(service.normalize({ asociacion: 'Texto viejo' }).historia_familiar, undefined);
});

test('un caficultor sin perfil no crea una finca a nombre del primer productor disponible', async t => {
  let created = false;
  t.mock.method(sequelize, 'query', async () => [[]]);
  const service = new FincaService({ create: async () => { created = true; } });
  await assert.rejects(service.create({ caficultor_id: other }, actor), error => error.statusCode === 404);
  assert.equal(created, false);
  await assert.rejects(service.empresaVinculada({ userRole: 'COMPRADOR_INTERNACIONAL' }), error => error.statusCode === 403);
});

test('actualiza los campos completos, conserva la imagen al omitirla y rechaza fincas de otra cuenta', async t => {
  let stored;
  const current={id:'finca',caficultor_id:own,altitud_msnm:1800,area_total_hectareas:10,area_protegida_hectareas:1,foto_portada_url:'/api/imagenes/original.webp'};
  t.mock.method(sequelize,'query',async sql=>sql.includes('WHERE usuario_id')?[[{id:own}]]:[[{caficultor_id:own,empresa_nombre:'Empresa real'}]]);
  const service=new FincaService({ findById:async()=>current,update:async(_id,payload)=>{stored=payload;return {...current,...payload};} });
  const result=await service.update('finca',{nombre_finca:'Nombre editado',altitud_msnm:2000,vereda:'Nueva',latitud:2,longitud:-76,
    area_total_hectareas:12,area_cafe_hectareas:8,area_otros_cultivos_hectareas:2,area_protegida_hectareas:1,tipo_manejo:'ORGANICO',caficultor_id:other},actor);
  assert.equal(result.altitud_msnm,2000);assert.equal(result.vereda,'Nueva');assert.equal(result.area_cafe_hectareas,8);
  assert.equal(result.foto_portada_url,current.foto_portada_url);assert.equal(stored.caficultor_id,undefined);
  assert.equal((await service.update('finca',{foto_portada_url:null},actor)).foto_portada_url,null);
  assert.equal((await service.update('finca',{foto_portada_url:'data:image/png;base64,nueva'},actor)).foto_portada_url,'data:image/png;base64,nueva');
  await assert.rejects(service.update('finca',{area_otros_cultivos_hectareas:20},actor),error=>error.statusCode===422);
  current.caficultor_id=other;
  await assert.rejects(service.update('finca',{nombre_finca:'Ajena'},actor),error=>error.statusCode===403);
});
