import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sequelize } from '../config/database.js';
import '../modules/index.js';
import Preoferta from '../modules/preofertas/Preoferta.js';
import Precinto from '../modules/inventario_precintos_qr/InventarioPrecintoQr.js';
import Saco from '../modules/sacos_cafe/SacoCafe.js';
import InspeccionService from '../modules/inspecciones_finca/services/InspeccionFincaService.js';
import InspeccionRepository from '../modules/inspecciones_finca/repository/InspeccionFincaRepository.js';
import muestrasService from '../modules/inventario_precintos_qr/services/MuestrasPrecintoService.js';
import Workflow from '../modules/preofertas/services/PreofertaWorkflowService.js';
import TrazabilidadRepository from '../modules/trazabilidad_escaneos/repository/TrazabilidadEscaneoRepository.js';
import InventarioPrecintoQrService from '../modules/inventario_precintos_qr/services/InventarioPrecintoQrService.js';

sequelize.options.logging = false;
const transaction = await sequelize.transaction();
try {
  const [profiles] = await sequelize.query(`SELECT p.id AS original_id,t.id AS tecnico_id,t.usuario_id,
    e.id AS empresa_id,e.usuario_id AS empresa_usuario
    FROM cosechas.preofertas p JOIN personas.caficultores c ON c.id=p.caficultor_id
    JOIN personas.empresas_exportadoras e ON e.id=c.empresa_exportadora_id
    JOIN personas.asistentes_tecnicos t ON t.empresa_id=e.id AND t.activo=true LIMIT 1`, { transaction });
  assert.ok(profiles.length, 'Se requiere una preoferta y un AT activo de su empresa');
  const profile = profiles[0];
  const original = (await Preoferta.findByPk(profile.original_id, { transaction })).toJSON();
  const { id: _oldId, ...base } = original;
  const pre = await Preoferta.create({ ...base, codigo_preoferta: `TEST-${randomUUID().slice(0,12)}`,
    empresa_aliada_asignada_id: profile.empresa_id, asistente_tecnico_id: profile.tecnico_id,
    laboratorio_asignado_id: null, estado: 'EN_INSPECCION_CAMPO', motivo_decision: null, fecha_decision: null }, { transaction });
  const rows = [];
  for (const tipo_precinto of ['MUESTRA','MUESTRA','SACO']) {
    const token = randomUUID();
    rows.push(await Precinto.create({ empresa_id: profile.empresa_id, asistente_tecnico_id: profile.tecnico_id,
      codigo_lote_fabricacion: `TEST-${randomUUID()}`, codigo_suncho_precinto: `PX-${token}`,
      token_qr_externo: token, token_qr_interno: randomUUID(), url_publica_trazabilidad: `https://example.test/trazabilidad/${token}`,
      tipo_precinto, estado: 'EN_CUSTODIA_TECNICO' }, { transaction }));
  }
  const [lab, comercial, saco] = rows;
  const actor = { id: profile.usuario_id, rol_principal: 'ASISTENTE_TECNICO' };
  const inventario = new InventarioPrecintoQrService({});
  const tecnico = { id: profile.tecnico_id, empresa_id: profile.empresa_id };
  assert.equal((await inventario.preofertaDelTecnico(pre.id, tecnico, transaction)).id,pre.id);
  assert.equal((await muestrasService.contexto(pre.id, actor, transaction)).empresa_id,profile.empresa_id);
  // Regresión: la empresa procede del caficultor cuando no hay asignación explícita.
  await pre.update({empresa_aliada_asignada_id:null},{transaction});
  assert.equal((await inventario.preofertaDelTecnico(pre.id, tecnico, transaction)).id,pre.id);
  assert.equal((await muestrasService.contexto(pre.id, actor, transaction)).empresa_id,profile.empresa_id);
  await assert.rejects(inventario.preofertaDelTecnico(pre.id,{...tecnico,id:randomUUID()},transaction),/no está asignada/);
  await assert.rejects(inventario.preofertaDelTecnico(pre.id,{...tecnico,empresa_id:randomUUID()},transaction),/no está asignada/);
  const [otrasEmpresas]=await sequelize.query('SELECT id FROM personas.empresas_exportadoras WHERE id<>:id LIMIT 1',
    {replacements:{id:profile.empresa_id},transaction});
  if(otrasEmpresas.length) {
    await pre.update({empresa_aliada_asignada_id:otrasEmpresas[0].id},{transaction});
    await assert.rejects(inventario.preofertaDelTecnico(pre.id,tecnico,transaction),/no está asignada/);
    await assert.rejects(muestrasService.contexto(pre.id,actor,transaction),/no está asignada/);
    await pre.update({empresa_aliada_asignada_id:null},{transaction});
  }
  const input = { preoferta_id: pre.id, token_qr_muestra_lab: lab.token_qr_externo,
    token_qr_muestra_comercial: comercial.token_qr_externo, fecha_visita: new Date(),
    estibas_madera_presentes: false, lugar_limpio_ventilado: true, empaque_bolsa_hermetica: true,
    humedad_pergamino_porcentaje: 11, humedad_relativa_ambiente: 65.5,
    fotos_evidencia: ['finca', 'productor', 'almacenamiento', 'cultivo', 'beneficiadero', 'secado', 'oferta', 'muestras'].map((tipo) => ({
      tipo, nombre: `${tipo}.webp`, url: `/api/imagenes/inspecciones-prueba-${tipo}.webp`,
    })), observaciones_tecnicas: 'Instalar estibas',
    // Estos valores no deben poder sustituir la identidad ni los seriales reales.
    asistente_tecnico_id: randomUUID(), codigo_precinto_muestra_comercial: 'FALSO' };
  await assert.rejects(muestrasService.preparar(actor, { ...input, token_qr_muestra_lab: saco.token_qr_externo }, transaction), /para sacos/);
  await assert.rejects(muestrasService.preparar({ id: randomUUID(), rol_principal: 'ASISTENTE_TECNICO' }, input, transaction), /no está asignada/);
  const service = new InspeccionService(new InspeccionRepository());
  await assert.rejects(service.create({ ...input, humedad_pergamino_porcentaje: 11.01 }, { transaction, muestrasActor: actor }), { statusCode: 422 });
  await assert.rejects(service.create({ ...input, fotos_evidencia: input.fotos_evidencia.slice(0, -1) }, { transaction, muestrasActor: actor }), { statusCode: 422 });
  const inspection = await service.create(input, { transaction, muestrasActor: actor });
  assert.equal(inspection.asistente_tecnico_id, profile.tecnico_id);
  assert.equal(inspection.codigo_precinto_muestra_lab, lab.codigo_suncho_precinto);
  assert.equal(inspection.codigo_precinto_muestra_comercial, comercial.codigo_suncho_precinto);
  assert.equal(inspection.resultado_inspeccion, 'SUBSANABLE');
  assert.equal(Number(inspection.humedad_pergamino_porcentaje), 11);
  assert.equal(Number(inspection.humedad_relativa_ambiente), 65.5);
  assert.deepEqual(inspection.fotos_evidencia, input.fotos_evidencia);
  for (const [precinto,destino] of [[lab,'LABORATORIO'],[comercial,'COMERCIAL']]) {
    await precinto.reload({ transaction });
    assert.equal(precinto.estado, 'VINCULADO_A_MUESTRA');
    assert.equal(precinto.muestra_destino, destino);
    assert.equal(precinto.inspeccion_muestra_id, inspection.id);
  }
  await assert.rejects(muestrasService.preparar(actor, input, transaction), /custodia/);
  const companyResult = await new Workflow().inspeccionCampo(pre.id, transaction);
  assert.equal(companyResult.codigo_precinto_muestra_lab, lab.codigo_suncho_precinto);
  // La consulta pública utiliza la misma transacción solamente durante esta prueba.
  const oldQuery = sequelize.query.bind(sequelize);
  sequelize.query = (sql, options) => oldQuery(sql, { ...options, transaction });
  try {
    const publicSample = await new TrazabilidadRepository().consultarFichaPublica(lab.token_qr_externo);
    assert.equal(publicSample.tipo_precinto, 'MUESTRA');
    assert.equal(publicSample.muestra_destino, 'LABORATORIO');
    assert.equal(Number(publicSample.peso_neto_kg), 1);
    assert.deepEqual(publicSample.imagenes_cafe.map(({ tipo }) => tipo), ['finca', 'almacenamiento', 'cultivo', 'beneficiadero', 'secado', 'oferta', 'muestras']);
  } finally { sequelize.query = oldQuery; }
  // Savepoint: una escritura rechazada por PostgreSQL no aborta la prueba exterior.
  await sequelize.query('SAVEPOINT tipo_saco', { transaction });
  await assert.rejects(Saco.create({ preoferta_id: pre.id, precinto_id: lab.id,
    asistente_tecnico_vinculo_id: profile.tecnico_id, numero_saco_consecutivo: 1, peso_neto_kg: 70,
    estado_saco: 'SELLADO_EN_FINCA' }, { transaction }), /tipo Saco/);
  await sequelize.query('ROLLBACK TO SAVEPOINT tipo_saco', { transaction });
  console.log('Muestras duales verificadas en PostgreSQL: tipo, custodia, identidad, seriales, no reutilización, informe de empresa y bloqueo de muestra como saco. Todo se revierte.');
} finally { await transaction.rollback(); await sequelize.close(); }
