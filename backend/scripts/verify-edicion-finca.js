import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import sharp from 'sharp';
import { sequelize } from '../config/database.js';
import Finca from '../modules/fincas/Finca.js';
import FincaRepository from '../modules/fincas/repository/FincaRepository.js';
import FincaService from '../modules/fincas/services/FincaService.js';
import LoteCultivo from '../modules/lotes_cultivo/LoteCultivo.js';
import LoteCultivoRepository from '../modules/lotes_cultivo/repository/LoteCultivoRepository.js';
import LoteCultivoService from '../modules/lotes_cultivo/services/LoteCultivoService.js';
import OfertasExternasRepository from '../modules/ofertas_productores_externos/OfertasExternasRepository.js';
import PreofertaRepository from '../modules/preofertas/repository/PreofertaRepository.js';
import PreofertaService from '../modules/preofertas/services/PreofertaService.js';
import PreofertaWorkflowService from '../modules/preofertas/services/PreofertaWorkflowService.js';
import imageStorage from '../services/ImageStorageService.js';

let transaction;
sequelize.options.logging=false;
const createdFiles=[];
try {
  transaction=await sequelize.transaction({logging:false});
  const [rows]=await sequelize.query(`SELECT f.id,c.usuario_id,e.usuario_id AS empresa_usuario FROM agronomia.fincas f
    JOIN personas.caficultores c ON c.id=f.caficultor_id
    JOIN personas.empresas_exportadoras e ON e.id=c.empresa_exportadora_id
    WHERE c.usuario_id IS NOT NULL AND e.usuario_id IS NOT NULL LIMIT 1`,{transaction,logging:false});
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
  const create = repo.create.bind(repo);
  repo.create = (data, options) => create(data, { ...options, transaction });
  const findCertificate = repo.findCertificate.bind(repo);
  repo.findCertificate = (id, caficultorId) => findCertificate(id, caficultorId, { transaction });
  const document = Buffer.from('%PDF-1.7\n%%EOF\n');
  const farmData = {
    nombre_finca: 'Prueba de certificación', departamento: 'Cauca', municipio: 'Piendamó',
    vereda: 'Vereda de prueba', altitud_msnm: 1900, area_total_hectareas: 12,
    area_cafe_hectareas: 7, area_otros_cultivos_hectareas: 3, area_protegida_hectareas: 2,
    historia_familiar: 'Finca familiar desde 1980',
    imagenes: ['/api/imagenes/fincas-prueba.webp'],
  };
  const certificate = { nombre: 'Certificación.pdf', base64: document.toString('base64') };
  await assert.rejects(service.create({ ...farmData, certificacion_pdf: { ...certificate, base64: 'YWJj' } }, actor), { statusCode: 422 });
  const registered = await service.create({ ...farmData, certificacion_pdf: certificate }, actor);
  assert.equal(registered.historia_familiar, farmData.historia_familiar);
  assert.equal(registered.certificacion_pdf_nombre, certificate.nombre);
  assert.equal(registered.certificacion_pdf_bytes, undefined);
  const certificateFile = await service.certificate(registered.id, actor);
  assert.deepEqual(certificateFile.bytes, document);
  assert.equal((await repo.findById(registered.id)).certificacion_pdf_bytes, undefined);
  await assert.rejects(service.certificate(registered.id, { ...actor, userRole: 'EMPRESA_EXPORTADORA' }), { statusCode: 403 });
  const [variedades] = await sequelize.query('SELECT id FROM agronomia.variedades_cafe ORDER BY id LIMIT 2', { transaction });
  assert.equal(variedades.length, 2, 'Se necesitan dos variedades para verificar que la preoferta copie la correcta');
  const lotes = new LoteCultivoService(new LoteCultivoRepository());
  const lot = await lotes.create({
    finca_id: registered.id, variedad_id: variedades[0].id, nombre_identificador: 'Lote de verificación',
    numero_arboles: 0, tipo_manejo: 'ORGANICO',
  }, { transaction });
  const storedLot = await LoteCultivo.findByPk(lot.id, { transaction });
  assert.equal(storedLot.tipo_manejo, 'ORGANICO');
  assert.equal(storedLot.tipo_secado, null);
  assert.equal(storedLot.numero_arboles, 0);
  const preofertas = new PreofertaService(new PreofertaRepository());
  const data = { loteId: lot.id, variedad_id: variedades[1].id, cantidad_kg: 500, precio_esperado_cop: 2500000 };
  await assert.rejects(preofertas.create(data, { ...actor, transaction }), { statusCode: 422 });
  const preoffer = await preofertas.create({
    ...data, tipoSecado: 'MECANICO_ESTATICO', descripcion_proceso: 'Procesado con secado controlado.',
    analisis_adjuntos: { fisico: certificate, sensorial: { ...certificate, nombre: 'Sensorial.pdf' } },
  }, { ...actor, transaction });
  assert.equal(preoffer.variedad_id, variedades[0].id);
  assert.equal(preoffer.secado, 'SILO_MECANICO');
  assert.equal(Number(preoffer.precio_esperado_cop), data.precio_esperado_cop);
  assert.equal(preoffer.descripcion_proceso, 'Procesado con secado controlado.');
  assert.deepEqual(await preofertas.analysisFiles(preoffer.id, actor.userId, transaction), [
    { tipo: 'fisico', nombre: certificate.nombre }, { tipo: 'sensorial', nombre: 'Sensorial.pdf' },
  ]);
  assert.deepEqual((await preofertas.analysisFile(preoffer.id, actor.userId, 'fisico', transaction)).contenido, document);
  await assert.rejects(preofertas.analysisFile(preoffer.id, '00000000-0000-0000-0000-000000000000', 'fisico', transaction), { statusCode: 404 });
  const publisherId = randomUUID();
  await sequelize.query(`INSERT INTO personas.productores_externos
    (id, caficultor_id, correo_electronico, nombres, apellidos, telefono_movil, departamento, municipio)
    VALUES ($id, $caficultorId, $correo, 'Productor', 'de prueba', '3001234567', 'Cauca', 'Piendamó')`, {
    transaction, logging: false,
    bind: { id: publisherId, caficultorId: preoffer.caficultor_id, correo: `verificacion-${publisherId}@example.test` },
  });
  const publicationPhotos = ['/api/imagenes/ofertas-cultivo.webp', '/api/imagenes/ofertas-finca.webp', '/api/imagenes/ofertas-almacenamiento.webp'];
  const publicationId = randomUUID();
  await new OfertasExternasRepository().save({
    id: publicationId, productorId: publisherId, hash: publisherId.replaceAll('-', '').repeat(2), variedad: 'Castillo',
    proceso: 'LAVADO', cantidad_sacos: 4, peso_total_kg: 500, precio_kg_cop: 18000,
    condiciones_version: '2026-12-16', imagenes_almacenamiento: publicationPhotos,
    contacto: { correo_electronico: `verificacion-${publisherId}@example.test`, nombres: 'Productor', apellidos: 'de prueba',
      telefono_movil: '3001234567', departamento: 'Cauca', municipio: 'Piendamó' },
  }, transaction);
  await sequelize.query(`UPDATE cosechas.ofertas_productores_externos SET publicada_en = now(), vinculada_en = now(),
    empresa_id = (SELECT empresa_exportadora_id FROM personas.caficultores WHERE id = $caficultorId),
    confirmacion_hash = NULL WHERE id = $id`, {
    transaction, logging: false, bind: { id: publicationId, caficultorId: preoffer.caficultor_id },
  });
  const workflow = new PreofertaWorkflowService();
  const empresa = { userId: rows[0].empresa_usuario, userRole: 'EMPRESA_EXPORTADORA' };
  const runTransaction = sequelize.transaction;
  try {
    sequelize.transaction = (work) => work(transaction);
    const ficha = await workflow.detalleEmpresa(preoffer.id, empresa);
    assert.deepEqual(ficha.publicacion_origen.imagenes, publicationPhotos);
    assert.equal(ficha.publicacion_origen.clasificadas, true);
    assert.deepEqual(ficha.finca.imagenes, registered.imagenes);
    assert.equal(ficha.finca.historia_familiar, farmData.historia_familiar);
    assert.equal(ficha.certificacion_pdf_nombre, certificate.nombre);
    assert.deepEqual(ficha.analisis_adjuntos.map(({ tipo }) => tipo), ['fisico', 'sensorial']);
    assert.deepEqual((await workflow.documentoEmpresa(preoffer.id, 'finca', empresa)).contenido, document);
    assert.deepEqual((await workflow.documentoEmpresa(preoffer.id, 'sensorial', empresa)).contenido, document);
  } finally {
    sequelize.transaction = runTransaction;
  }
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
  console.log('OK: registro de finca y preoferta. La empresa autorizada puede consultar las fotos y descargar los documentos. Datos de prueba revertidos.');
} catch(error) { console.error('Falló la verificación:',error.original?.code||error.code||error.name,error.message);process.exitCode=1; }
finally { if(transaction)await transaction.rollback();await imageStorage.cleanup(createdFiles);await sequelize.close(); }
