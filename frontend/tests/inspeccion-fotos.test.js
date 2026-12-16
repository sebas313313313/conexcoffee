import test from 'node:test';
import assert from 'node:assert/strict';
import { prepararFotoInspeccion, fotosInspeccionPayload } from '../src/features/tecnico/lib/fotosInspeccion.js';

test('lee al seleccionar y finaliza con la evidencia preparada aunque se pierda el acceso al archivo original',async()=>{
  const original=globalThis.FileReader;
  let reads=0,disponible=true;
  globalThis.FileReader=class {
    readAsDataURL(){reads++;queueMicrotask(()=>{
      if(!disponible)this.onerror();
      else {this.result='data:image/jpeg;base64,aW1hZ2Vu';this.onload();}
    });}
  };
  try {
    const foto=await prepararFotoInspeccion({name:'almacenamiento.jpg',type:'image/jpeg',size:100});
    assert.equal(reads,1);
    disponible=false;
    const evidencia=fotosInspeccionPayload({almacenamiento:foto,finca:null});
    assert.deepEqual(evidencia,[{tipo:'almacenamiento',nombre:'almacenamiento.jpg',url:'data:image/jpeg;base64,aW1hZ2Vu'}]);
    assert.equal(reads,1,'Finalizar no debe volver a leer el archivo local');
    await assert.rejects(prepararFotoInspeccion({name:'inaccesible.jpg',type:'image/jpeg',size:100}),/leer la imagen/);
  } finally {if(original===undefined)delete globalThis.FileReader;else globalThis.FileReader=original;}
});
test('rechaza formato o tamaño inválidos antes de intentar guardar la inspección',async()=>{
  await assert.rejects(prepararFotoInspeccion({name:'archivo.txt',type:'text/plain',size:10}),/JPG, PNG, WebP o AVIF/);
  await assert.rejects(prepararFotoInspeccion({name:'grande.jpg',type:'image/jpeg',size:6*1024*1024}),/5 MB/);
  assert.deepEqual(fotosInspeccionPayload({almacenamiento:null,finca:null}),[]);
});
