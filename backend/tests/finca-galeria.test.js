import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { normalizeFincaGallery } from '../modules/fincas/galeria.js';
import { ImageStorageService } from '../services/ImageStorageService.js';

test('conserva la portada histórica y permite cambiarla sin perder las otras fotos',()=>{
  const old='/api/imagenes/antigua.webp', next='/api/imagenes/otra.webp';
  assert.deepEqual(normalizeFincaGallery({foto_portada_url:old}),{imagenes:[old],foto_portada_url:old});
  const current={imagenes:[old,next],foto_portada_url:old};
  assert.equal(normalizeFincaGallery({imagenes:[old,next],foto_portada_url:next},current).foto_portada_url,next);
  assert.deepEqual(normalizeFincaGallery({imagenes:[next]},current),{imagenes:[next],foto_portada_url:next});
  assert.deepEqual(normalizeFincaGallery({imagenes:[],foto_portada_url:null},current),{imagenes:[],foto_portada_url:null});
  assert.deepEqual(normalizeFincaGallery({nombre_finca:'Cambio de nombre'},current),{});
});
test('rechaza duplicados, portada ajena, arreglos inválidos y más de 8 fotos',()=>{
  for(const input of [{imagenes:'foto'},{imagenes:['/a','/a']},{imagenes:['/a'],foto_portada_url:'/otra'},
    {imagenes:Array.from({length:9},(_,i)=>`/foto-${i}`)},{imagenes:[null]}]) {
    assert.throws(()=>normalizeFincaGallery(input),error=>error.statusCode===422);
  }
});
test('la portada nueva y su copia en la galería generan un solo archivo comprimido',async()=>{
  const directory=await mkdtemp(path.join(os.tmpdir(),'finca-galeria-'));
  try {
    const storage=new ImageStorageService(directory);
    const buffer=await sharp({create:{width:15,height:10,channels:3,background:'white'}}).png().toBuffer();
    const source=`data:image/png;base64,${buffer.toString('base64')}`;
    const prepared=await storage.prepare({foto_portada_url:source,imagenes:[source,'/api/imagenes/existente.webp']},{foto_portada_url:{},imagenes:{}});
    assert.equal(prepared.files.length,1);
    assert.equal(prepared.data.foto_portada_url,prepared.data.imagenes[0]);
    assert.match(prepared.data.imagenes[0],/^\/api\/imagenes\/fincas-.*\.webp$/);
    assert.equal(prepared.data.imagenes[1],'/api/imagenes/existente.webp');
    await storage.cleanup(prepared.files);
    await assert.rejects(storage.prepare({imagenes:[source,'data:image/png;base64,invalido']},{imagenes:{}}));
    assert.deepEqual(await readdir(directory),[],'No quedan archivos al fallar una imagen de la galería');
  } finally {
    assert.equal(path.dirname(directory),path.resolve(os.tmpdir()));
    assert.match(path.basename(directory),/^finca-galeria-/);
    await rm(directory,{recursive:true,force:true});
  }
});
