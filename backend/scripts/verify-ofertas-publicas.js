import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sequelize } from '../config/database.js';
import Preoferta from '../modules/preofertas/Preoferta.js';
import Repository from '../modules/logistica_empresa/LogisticaRepository.js';
import Trillas from '../modules/logistica_empresa/LogisticaService.js';
import Containers from '../modules/logistica_empresa/ContenedorService.js';
import Ofertas from '../modules/preofertas/services/OfertasPublicasService.js';
import Workflow from '../modules/preofertas/services/PreofertaWorkflowService.js';

sequelize.options.logging=false;
const originalTransaction=sequelize.transaction.bind(sequelize);
let tx;
try {
  tx=await originalTransaction();
  sequelize.transaction=(options,callback)=>typeof options==='function'?options(tx):typeof callback==='function'?callback(tx):originalTransaction({...options,transaction:tx});
  const repo=new Repository();
  const query=repo.rows.bind(repo);
  repo.rows=(sql,params,transaction)=>query(sql,params,transaction||tx);
  repo.transaction=async callback=>callback(tx);
  const [profile]=await repo.rows(`SELECT e.id AS empresa,e.usuario_id AS empresa_usuario,l.id AS lab,l.usuario_id AS lab_usuario,
    b.id AS broker,p.id AS pre,co.usuario_id AS comprador_usuario,co.pais_destino
    FROM personas.empresas_exportadoras e JOIN personas.laboratorios l ON l.empresa_id=e.id AND l.activo=true
    JOIN personas.brokers b ON b.empresa_exportadora_is=e.id AND b.activo=true
    JOIN personas.caficultores c ON c.empresa_exportadora_id=e.id JOIN cosechas.preofertas p ON p.caficultor_id=c.id
    CROSS JOIN personas.compradores_internacionales co WHERE co.activo=true LIMIT 1`);
  assert.ok(profile,'Se requieren perfiles de empresa, laboratorio, broker y comprador');
  const company={userRole:'EMPRESA_EXPORTADORA',userId:profile.empresa_usuario};
  const buyer={userRole:'COMPRADOR_INTERNACIONAL',userId:profile.comprador_usuario};
  const lab={userRole:'LABORATORIO',userId:profile.lab_usuario};
  const original=(await Preoferta.findByPk(profile.pre,{transaction:tx})).toJSON(); delete original.id;
  const pre=await Preoferta.create({...original,codigo_preoferta:`PUB-${randomUUID().slice(0,12)}`,estado:'OFERTA_PUBLICADA',
    cantidad_kg:1000,empresa_aliada_asignada_id:profile.empresa,laboratorio_asignado_id:profile.lab},{transaction:tx});
  await repo.rows("INSERT INTO cosechas.ofertas_publicadas(preoferta_id,precio_kg_usd,precio_kg_cop,trm_cop,fecha_trm,empaque_kg,instrucciones_empaque) VALUES(:id,12.50,50000,4000,'2026-12-09',70,'Rotular lote')",{id:pre.id});
  const offers=new Ofertas();
  const offerRows=offers.rows.bind(offers); offers.rows=(sql,params,transaction)=>offerRows(sql,params,transaction||tx);
  const trillas=new Trillas(repo),containers=new Containers(repo);
  assert.equal((await offers.listar(pre.id,tx))[0].disponible_compra,false);
  await assert.rejects(offers.comprar(pre.id,{cantidad_sacos:1,puerto_destino:'Hamburgo'},buyer),e=>e.statusCode===409);
  await trillas.recibir(pre.id,{pesoRecibido:1000,laboratorioId:profile.lab},company);
  const [pending]=await trillas.trillas(company,tx,pre.id);
  await trillas.evaluar(pending.trilla_id,{analista_nombre:'Verificación transaccional',peso_muestra_analizada_gramos:350,
    humedad_porcentaje:11,densidad_g_l:700,actividad_agua_aw:0.6,factor_rendimiento:88,es_conforme:true},lab);
  await assert.rejects(trillas.preparar(pre.id,{malla:18,norma:'Prueba',empaqueKg:25,excelsoKg:800,pasillasKg:100},company,true),e=>e.statusCode===422);
  await trillas.preparar(pre.id,{malla:18,norma:'Prueba',empaqueKg:70,excelsoKg:800,pasillasKg:100},company,true);
  const [realWeight] = await new Workflow().snapshots([pre.id],tx);
  assert.equal(realWeight.origen_peso_configuracion,'TRILLA');
  assert.equal(realWeight.cantidad_kg_configurada,800,'El peso real no vuelve a multiplicarse por el rendimiento');
  assert.equal((await offers.listar(pre.id,tx))[0].sacos_disponibles,11);
  await assert.rejects(offers.comprar(pre.id,{cantidad_sacos:1.5,puerto_destino:'Hamburgo'},buyer),e=>e.statusCode===422);
  const first=await offers.comprar(pre.id,{cantidad_sacos:2,puerto_destino:'Hamburgo',precio_kg_usd:1,comprador_id:randomUUID()},buyer);
  const second=await offers.comprar(pre.id,{cantidad_sacos:3,puerto_destino:'Bremen'},buyer);
  assert.equal(Number(first.total_kilos),140); assert.equal(Number(first.precio_por_kilo_usd),12.5);
  assert.equal(Number(first.monto_total_usd),1750); assert.equal(first.contenedor_id,null);
  assert.equal((await offers.listar(pre.id,tx))[0].sacos_disponibles,6);
  await assert.rejects(offers.comprar(pre.id,{cantidad_sacos:7,puerto_destino:'Hamburgo'},buyer),e=>e.statusCode===409);
  const input={codigo:`PUB-C-${randomUUID().slice(0,8)}`,broker_destino_id:profile.broker,pais_destino:profile.pais_destino,
    puerto_destino:'Hamburgo',puerto_embarque_colombia:'Buenaventura',capacidad_total_kg:500,
    fecha_apertura:'2026-11-27',fecha_cierre_estimada:'2026-12-10',fecha_envio:'2026-12-20'};
  const container=await containers.create(input,company);
  await assert.rejects(containers.assign(container.id,[pre.id],company),e=>e.statusCode===422);
  await assert.rejects(containers.assign(container.id,[second.id],company),e=>e.statusCode===422);
  const assigned=await containers.assign(container.id,[first.id],company);
  assert.equal(assigned.kilos_carga,140); assert.equal(assigned.ofertas_asignadas[0].sacos,2);
  assert.equal(assigned.ofertas_asignadas[0].pedido_id,first.id);
  await assert.rejects(containers.update(container.id,{puerto_destino:'Bremen'},company),e=>e.statusCode===422);
  const other=await containers.create({...input,codigo:`PUB-B-${randomUUID().slice(0,8)}`,puerto_destino:'Bremen'},company);
  assert.equal((await containers.assign(other.id,[second.id],company)).kilos_carga,210);
  await assert.rejects(containers.assign(other.id,[first.id],company),e=>e.statusCode===409);
  const small=await containers.create({...input,codigo:`PUB-S-${randomUUID().slice(0,8)}`,capacidad_total_kg:100},company);
  const third=await offers.comprar(pre.id,{cantidad_sacos:2,puerto_destino:'Hamburgo'},buyer);
  await assert.rejects(containers.assign(small.id,[third.id],company),e=>e.statusCode===409);
  assert.equal((await containers.remove(container.id,first.id,company)).kilos_carga,0);
  assert.equal((await repo.one('SELECT contenedor_id FROM finanzas.pedidos_internacionales WHERE id=:id',{id:first.id})).contenedor_id,null);
  assert.equal((await offers.listar(pre.id,tx))[0].sacos_disponibles,4,'Retirar del contenedor no cancela la compra ni libera stock');
  console.log('OK: publicación, stock por sacos enteros, precio del servidor, compras parciales, destino, carga por pedido y capacidad. Datos revertidos.');
} catch(error){console.error('Falló la verificación:',error.original?.code||error.code||error.name,error.message);process.exitCode=1;}
finally {if(tx)await tx.rollback();sequelize.transaction=originalTransaction;await sequelize.close();}
