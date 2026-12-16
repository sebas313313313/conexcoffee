import test from 'node:test';
import assert from 'node:assert/strict';
import {galeriaTrazabilidad} from '../src/features/trazabilidad/lib/galeria.js';

test('la portada elegida es siempre la imagen principal aunque aparezca al final de la galería',()=>{
  const images=galeriaTrazabilidad({foto_portada_url:'/api/imagenes/portada.webp',nombre_finca:'El origen',
    imagenes_finca:['/api/imagenes/finca.webp','/api/imagenes/portada.webp'],
    imagenes_cafe:[{url:'/api/imagenes/cafe.webp',tipo:'almacenamiento'},{url:'/api/imagenes/finca.webp',tipo:'finca'}]});
  assert.deepEqual(images.map(image=>image.url),['/api/imagenes/portada.webp','/api/imagenes/finca.webp','/api/imagenes/cafe.webp']);
  assert.equal(images[0].portada,true);assert.equal(images[0].label,'Portada de El origen');
  assert.equal(images[2].label,'Almacenamiento del café');
});
test('sin portada utiliza imágenes reales disponibles y sin imágenes no inventa una de demostración',()=>{
  assert.equal(galeriaTrazabilidad({imagenes_cafe:['/api/imagenes/cafe.webp']})[0].url,'/api/imagenes/cafe.webp');
  assert.deepEqual(galeriaTrazabilidad({foto_portada_url:null,imagenes_finca:null,imagenes_cafe:null}),[]);
});
test('no renderiza esquemas inseguros, datos base64 ni referencias temporales del navegador',()=>{
  const images=galeriaTrazabilidad({imagenes_finca:['javascript:alert(1)','data:image/jpeg;base64,AAA','blob:test','//otro-host/image.jpg','/api/imagenes/valida.webp','https://example.test/finca.jpg']});
  assert.deepEqual(images.map(image=>image.url),['/api/imagenes/valida.webp','https://example.test/finca.jpg']);
});
