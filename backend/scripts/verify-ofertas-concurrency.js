import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sequelize } from '../config/database.js';
import Preoferta from '../modules/preofertas/Preoferta.js';
import Repository from '../modules/logistica_empresa/LogisticaRepository.js';
import Trillas from '../modules/logistica_empresa/LogisticaService.js';
import Containers from '../modules/logistica_empresa/ContenedorService.js';
import Ofertas from '../modules/preofertas/services/OfertasPublicasService.js';

sequelize.options.logging=false;
let setup,committed=false,preId;
const containerIds=[];
try {
  setup=await sequelize.transaction();
  const repo=new Repository();const baseRows=repo.rows.bind(repo);
  repo.rows=(sql,params,tx)=>baseRows(sql,params,tx||setup);repo.transaction=async fn=>fn(setup);
  const [profile]=await repo.rows(`SELECT e.id AS empresa,e.usuario_id AS empresa_usuario,l.id AS lab,l.usuario_id AS lab_usuario,
    b.id AS broker,p.id AS pre,co.usuario_id AS comprador_usuario,co.pais_destino
    FROM personas.empresas_exportadoras e JOIN personas.laboratorios l ON l.empresa_id=e.id AND l.activo=true
    JOIN personas.brokers b ON b.empresa_exportadora_is=e.id AND b.activo=true
    JOIN personas.caficultores c ON c.empresa_exportadora_id=e.id JOIN cosechas.preofertas p ON p.caficultor_id=c.id
    CROSS JOIN personas.compradores_internacionales co WHERE co.activo=true LIMIT 1`);
  assert.ok(profile);
  const company={userRole:'EMPRESA_EXPORTADORA',userId:profile.empresa_usuario};
  const buyer={userRole:'COMPRADOR_INTERNACIONAL',userId:profile.comprador_usuario};
  const lab={userRole:'LABORATORIO',userId:profile.lab_usuario};
  const original=(await Preoferta.findByPk(profile.pre,{transaction:setup})).toJSON();delete original.id;
  const pre=await Preoferta.create({...original,codigo_preoferta:`RACE-P-${randomUUID().slice(0,10)}`,estado:'OFERTA_PUBLICADA',
    cantidad_kg:300,empresa_aliada_asignada_id:profile.empresa,laboratorio_asignado_id:profile.lab},{transaction:setup});preId=pre.id;
  await repo.rows('INSERT INTO cosechas.ofertas_publicadas(preoferta_id,precio_kg_usd) VALUES(:id,12.50)',{id:preId});
  const trillas=new Trillas(repo),containers=new Containers(repo);
  await trillas.recibir(preId,{pesoRecibido:300,laboratorioId:profile.lab},company);
  const [pending]=await trillas.trillas(company,setup,preId);
  await trillas.evaluar(pending.trilla_id,{analista_nombre:'Prueba concurrente',peso_muestra_analizada_gramos:350,
    humedad_porcentaje:11,densidad_g_l:700,actividad_agua_aw:0.6,factor_rendimiento:88,es_conforme:true},lab);
  await trillas.preparar(preId,{malla:18,norma:'Prueba',empaqueKg:70,excelsoKg:210,pasillasKg:50},company,true);
  for(let i=0;i<3;i++){
    const container=await containers.create({codigo:`RACE-C-${randomUUID().slice(0,10)}`,broker_destino_id:profile.broker,
      pais_destino:profile.pais_destino,puerto_destino:'Hamburgo',capacidad_total_kg:140,
      fecha_apertura:'2026-11-27',fecha_cierre_estimada:'2026-12-10',fecha_envio:'2026-12-20'},company);containerIds.push(container.id);
  }
  await setup.commit();committed=true;
  const offers=new Ofertas();
  const attempts=await Promise.allSettled([1,2].map(()=>offers.comprar(preId,{cantidad_sacos:2,puerto_destino:'Hamburgo'},buyer)));
  assert.equal(attempts.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(attempts.filter(r=>r.status==='rejected'&&r.reason.statusCode===409).length,1);
  const winner=attempts.find(r=>r.status==='fulfilled').value;
  const remaining=await offers.comprar(preId,{cantidad_sacos:1,puerto_destino:'Hamburgo'},buyer);
  assert.equal((await offers.listar(preId))[0].sacos_disponibles,0);
  const logistics=new Containers();
  const orders=[winner.id,remaining.id];
  const assignments=await Promise.allSettled(orders.map(id=>logistics.assign(containerIds[0],[id],company)));
  assert.equal(assignments.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(assignments.filter(r=>r.status==='rejected'&&r.reason.statusCode===409).length,1);
  assert.ok((await logistics.detail(containerIds[0],company)).kilos_carga<=140);
  const freeOrder=orders[assignments.findIndex(r=>r.status==='rejected')];
  const duplicated=await Promise.allSettled(containerIds.slice(1).map(id=>logistics.assign(id,[freeOrder],company)));
  assert.equal(duplicated.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(duplicated.filter(r=>r.status==='rejected'&&r.reason.statusCode===409).length,1);
  console.log('OK: compras simultáneas no sobrevendieron sacos; asignaciones simultáneas no excedieron capacidad ni duplicaron pedidos.');
}catch(error){console.error('Falló la concurrencia:',error.original?.code||error.code||error.name,error.message);process.exitCode=1;}
finally {
  if(setup&&!setup.finished)await setup.rollback();
  if(committed)await sequelize.transaction(async transaction=>{
    const query=(sql,replacements={})=>sequelize.query(sql,{replacements,transaction});
    const [related]=await query(`SELECT id FROM calidad.evaluaciones_fisicas WHERE preoferta_id=:id
      UNION SELECT id FROM finanzas.pedidos_internacionales WHERE preoferta_id=:id`,{id:preId});
    await query('DELETE FROM logistica.contenedor_pedidos WHERE preoferta_id=:id',{id:preId});
    await query('DELETE FROM finanzas.pedidos_internacionales WHERE preoferta_id=:id',{id:preId});
    await query('DELETE FROM logistica.contenedores_virtuales WHERE id IN (:ids)',{ids:containerIds});
    await query('UPDATE cosechas.trillas SET evaluacion_id=NULL WHERE preoferta_id=:id',{id:preId});
    await query('DELETE FROM calidad.evaluaciones_fisicas WHERE preoferta_id=:id',{id:preId});
    await query('DELETE FROM cosechas.trillas WHERE preoferta_id=:id',{id:preId});
    await query('DELETE FROM cosechas.ofertas_publicadas WHERE preoferta_id=:id',{id:preId});
    await query('DELETE FROM cosechas.preofertas WHERE id=:id',{id:preId});
    await query('DELETE FROM auditoria.registro_cambios WHERE registro_id IN (:ids)',{ids:[preId,...containerIds,...related.map(r=>r.id)]});
  });
  await sequelize.close();
}
