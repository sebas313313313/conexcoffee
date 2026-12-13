import assert from 'node:assert/strict';
import path from 'node:path';
import sharp from 'sharp';
import { sequelize } from '../config/database.js';
import Finca from '../modules/fincas/Finca.js';
import FincaRepository from '../modules/fincas/repository/FincaRepository.js';
import FincaService from '../modules/fincas/services/FincaService.js';
import imageStorage from '../services/ImageStorageService.js';

let transaction;
sequelize.options.logging=false;
const createdFiles=[];
try {
  transaction=await sequelize.transaction({logging:false});
  const [rows]=await sequelize.query(`SELECT f.id,c.usuario_id FROM agronomia.fincas f
    JOIN personas.caficultores c ON c.id=f.caficultor_id WHERE c.usuario_id IS NOT NULL LIMIT 1`,{transaction,logging:false});
  assert.ok(rows.length,'Se necesita una finca con caficultor para verificar la edición');
  const original=await Finca.findByPk(rows[0].id,{transaction,logging:false});
  const base=original.toJSON(); delete base.id;
  const copy=await Finca.create({...base,nombre_finca:'Verificación transaccional de edición',imagenes:[],foto_portada_url:null},{transaction,logging:false});
  const repo=new FincaRepository();
  for(const method of ['findById','update']) {
    const originalMethod=repo[method].bind(repo);
    repo[method]=method==='update'?(id,data,options={})=>originalMethod(id,data,{...options,transaction,logging:false})
      :(id,options={})=>originalMethod(id,{...options,transaction,logging:false});
  }
  const service=new FincaService(repo);
  const image=await sharp({create:{width:20,height:20,channels:3,background:'white'}}).png().toBuffer();
  const actor={userId:rows[0].usuario_id,userRole:'CAFICULTOR'};
  const edited=await service.update(copy.id,{
    nombre_finca:'Nombre nuevo',departamento:'Cauca',municipio:'Piendamó',vereda:'Vereda de prueba',latitud:2.5,longitud:-76,
    altitud_msnm:1900,area_total_hectareas:12,area_cafe_hectareas:7,area_otros_cultivos_hectareas:3,area_protegida_hectareas:1,
    tipo_manejo:'ORGANICO',historia_familiar:'Historia de prueba',foto_portada_url:`data:image/png;base64,${image.toString('base64')}`,
  },actor);
  assert.match(edited.foto_portada_url,/^\/api\/imagenes\/fincas-[a-f0-9-]+\.webp$/);
  createdFiles.push({filepath:path.join(imageStorage.directory,path.basename(edited.foto_portada_url))});
  const saved=await Finca.findByPk(copy.id,{transaction,logging:false});
  assert.equal(saved.nombre_finca,'Nombre nuevo');assert.equal(saved.altitud_msnm,1900);
  assert.equal(Number(saved.area_cafe_hectareas),7);assert.equal(Number(saved.area_otros_cultivos_hectareas),3);
  assert.equal(Number(saved.latitud),2.5);assert.equal(saved.historia_familiar,'Historia de prueba');
  assert.equal((await service.update(copy.id,{nombre_finca:'Conservar imagen'},actor)).foto_portada_url,edited.foto_portada_url);
  const second=await sharp({create:{width:16,height:20,channels:3,background:'black'}}).png().toBuffer();
  const secondSource=`data:image/png;base64,${second.toString('base64')}`;
  const gallery=await service.update(copy.id,{imagenes:[edited.foto_portada_url,secondSource],foto_portada_url:secondSource},actor);
  assert.equal(gallery.imagenes.length,2);assert.equal(gallery.foto_portada_url,gallery.imagenes[1]);
  createdFiles.push({filepath:path.join(imageStorage.directory,path.basename(gallery.imagenes[1]))});
  const switched=await service.update(copy.id,{imagenes:gallery.imagenes,foto_portada_url:gallery.imagenes[0]},actor);
  assert.deepEqual(switched.imagenes,gallery.imagenes);assert.equal(switched.foto_portada_url,gallery.imagenes[0]);
  const removed=await service.update(copy.id,{imagenes:[gallery.imagenes[1]]},actor);
  assert.equal(removed.foto_portada_url,gallery.imagenes[1]);
  const reloaded=await Finca.findByPk(copy.id,{transaction,logging:false});
  assert.deepEqual(reloaded.imagenes,[gallery.imagenes[1]]);
  assert.equal((await service.update(copy.id,{foto_portada_url:null},actor)).foto_portada_url,null);
  console.log('OK: edición completa, áreas, galería comprimida, cambio de portada, eliminación y persistencia. Datos de prueba revertidos.');
} catch(error) { console.error('Falló la verificación:',error.original?.code||error.code||error.name,error.message);process.exitCode=1; }
finally { if(transaction)await transaction.rollback();await imageStorage.cleanup(createdFiles);await sequelize.close(); }
