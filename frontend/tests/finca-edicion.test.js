import test from 'node:test';
import assert from 'node:assert/strict';
import { initialFincaEdition, fincaEditionPayload } from '../src/features/caficultor/lib/fincaEdicion.js';

const raw = { nombre_finca:'La finca',departamento:'Cauca',municipio:'Piendamó',vereda:'Prueba',
  altitud_msnm:1800,area_total_hectareas:10,area_cafe_hectareas:6,area_otros_cultivos_hectareas:2,
  area_protegida_hectareas:1,foto_portada_url:'/api/imagenes/finca.webp',latitud:0,longitud:-76.5 };
test('la edición parte de datos persistidos y conserva cero, imagen y conservación',()=>{
  const form=initialFincaEdition({...raw,areaCafe:99,altura:999,logoUrl:'vieja'});
  assert.equal(form.area_cafe_hectareas,undefined);assert.equal(form.altitud_msnm,1800);
  assert.equal(form.foto_portada_url,raw.foto_portada_url);assert.equal(form.latitud,0);
  const result=fincaEditionPayload(form);
  assert.equal(result.longitud,-76.5);assert.equal(result.latitud,0);
  assert.equal(result.area_protegida_hectareas,1);assert.equal(result.nombre,undefined);
});
test('rechaza áreas cuya suma supera el total y conserva una eliminación explícita de imagen',()=>{
  const form=initialFincaEdition(raw);
  assert.throws(()=>fincaEditionPayload({...form,area_total_hectareas:2}),/superar/);
  assert.throws(()=>fincaEditionPayload({...form,area_total_hectareas:''}),/válidos/);
  assert.equal(fincaEditionPayload({...form,foto_portada_url:null}).foto_portada_url,null);
});

test('carga la galería histórica y conserva la portada elegida al preparar la edición',()=>{
  assert.deepEqual(initialFincaEdition(raw).imagenes,[raw.foto_portada_url]);
  const image='/api/imagenes/segunda.webp';
  const form=initialFincaEdition({...raw,imagenes:[raw.foto_portada_url,image],foto_portada_url:image});
  assert.equal(form.imagenes.length,2);assert.equal(form.foto_portada_url,image);
  assert.deepEqual(fincaEditionPayload(form).imagenes,form.imagenes);
});
