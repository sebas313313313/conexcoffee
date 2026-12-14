import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sequelize } from '../config/database.js';
import BrokerPanelService from '../modules/brokers/BrokerPanelService.js';

// Solo lectura: contrasta las respuestas con relaciones persistidas, sin crear datos demo.
sequelize.options.logging = false;
try {
  const service = new BrokerPanelService();
  const [profiles] = await sequelize.query(`SELECT id,usuario_id,empresa_exportadora_is AS empresa_id
    FROM personas.brokers WHERE activo=true AND empresa_exportadora_is IS NOT NULL ORDER BY id LIMIT 2`);
  assert.ok(profiles.length, 'No hay brokers activos vinculados a empresas para comprobar las consultas reales');
  for (const profile of profiles) {
    const actor = { id: profile.usuario_id, rol_principal: 'BROKER' };
    const preofertas = await service.preofertas(actor);
    const ofertas = await service.ofertas(actor);
    const pedidos = await service.pedidos(actor);
    const compradores = await service.compradores(actor);
    const expected = async (sql, replacements) => (await sequelize.query(sql, { replacements }))[0];
    const ownPre = await expected(`SELECT p.id,p.estado FROM cosechas.preofertas p JOIN personas.caficultores c ON c.id=p.caficultor_id
      WHERE COALESCE(p.empresa_aliada_asignada_id,c.empresa_exportadora_id)=:empresa`, { empresa: profile.empresa_id });
    assert.deepEqual(preofertas.map(row=>row.id).sort(), ownPre.map(row=>row.id).sort());
    const visible = await expected(`SELECT p.id FROM cosechas.preofertas p JOIN personas.caficultores c ON c.id=p.caficultor_id
      WHERE COALESCE(p.empresa_aliada_asignada_id,c.empresa_exportadora_id)=:empresa
        OR (p.estado='OFERTA_LIBRE' AND (p.fecha_expiracion_oferta_libre IS NULL OR p.fecha_expiracion_oferta_libre>now()))`,{empresa:profile.empresa_id});
    assert.deepEqual(ofertas.map(row=>row.id).sort(),visible.map(row=>row.id).sort());
    if(ofertas.length) {
      const detail=await service.detalleOferta(ofertas[0].id,actor);
      assert.equal(detail.id,ofertas[0].id);assert.equal(detail.solo_lectura,true);
      assert.ok(detail.productor);assert.ok(detail.laboratorio);
      assert.ok(!Object.keys(detail.flujo).some(key=>key.startsWith('puede_')));
    }
    const ownOrders = await expected(`SELECT p.id,p.comprador_id FROM finanzas.pedidos_internacionales p
      JOIN logistica.contenedores_virtuales c ON c.id=p.contenedor_id
      WHERE c.broker_destino_id=:broker AND c.empresa_exportadora_id=:empresa`, { broker: profile.id, empresa: profile.empresa_id });
    assert.deepEqual(pedidos.map(row=>row.id).sort(),ownOrders.map(row=>row.id).sort());
    const buyerIds = [...new Set(ownOrders.map(row=>row.comprador_id))].sort();
    assert.deepEqual(compradores.map(row=>row.id).sort(),buyerIds);
    const page = await service.contenedores(actor, { page: 1, limit: 100 });
    assert.ok(page.data.every(row=>row.broker_destino_id===profile.id && row.empresa_exportadora_id===profile.empresa_id));
    assert.ok(!JSON.stringify({ preofertas,ofertas,pedidos,compradores }).includes('hash_contrasena'));
    console.log(JSON.stringify({ preofertas: preofertas.length, ofertas: ofertas.length,
      pedidos: pedidos.length, compradores: compradores.length, contenedores: page.meta.totalRecords }));
  }
  await assert.rejects(service.perfil({ id: randomUUID(), rol_principal: 'BROKER' }),error=>error.statusCode===403);
  console.log('Panel del broker verificado contra PostgreSQL: relaciones y permisos correctos; sin modificar registros.');
} finally { await sequelize.close(); }
