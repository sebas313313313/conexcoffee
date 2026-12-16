import test from 'node:test';
import assert from 'node:assert/strict';
import {eventoPayload,asistentePayload,estadoEvento,inscripcionAbierta,fechaEvento} from '../src/features/broker/lib/eventos.js';
import {brokerData,selectBrokerData} from '../src/context/broker/data.js';

test('horario colombiano se convierte a UTC independientemente de la zona del dispositivo y el cupo vacío es null',()=>{
  const dto=eventoPayload({tipo:'EVENTO',titulo:'Actividad',fecha_inicio:'2026-12-20T10:00',fecha_fin:'2026-12-20T12:00',cupo:'',estado:'FINALIZADO',broker_id:'ajeno'});
  assert.equal(dto.fecha_inicio,'2026-12-20T15:00:00.000Z');assert.equal(dto.fecha_fin,'2026-12-20T17:00:00.000Z');
  assert.equal(dto.cupo,null);assert.equal(dto.estado,undefined);assert.equal(dto.broker_id,undefined);
  assert.ok(fechaEvento(dto.fecha_inicio).includes('10:00'));
});
test('asistente externo requiere solo datos de contacto, sin estados o identidades del servidor',()=>{
  const dto=asistentePayload({nombre:'Asistente',empresa:'Café',correo:'  PRUEBA@example.test ',telefono:'',observaciones:'',estado:'ASISTIO',evento_id:'otro'});
  assert.equal(dto.correo,'prueba@example.test');assert.equal(dto.telefono,null);assert.equal(dto.estado,undefined);assert.equal(dto.evento_id,undefined);
});
test('agenda distingue programado, en curso, pendiente de cierre, finalizado y cancelado',()=>{
  const evento={estado:'PROGRAMADO',fecha_inicio:'2026-12-20T15:00:00Z',fecha_fin:'2026-12-20T17:00:00Z'};
  const now=Date.parse('2026-12-20T16:00:00Z');
  assert.equal(estadoEvento(evento,now),'En curso');assert.equal(inscripcionAbierta(evento,now),true);
  assert.equal(estadoEvento(evento,now-7200000),'Programado');
  assert.equal(estadoEvento(evento,now+7200000),'Pendiente de cierre');assert.equal(inscripcionAbierta(evento,now+7200000),false);
  for(const estado of ['FINALIZADO','CANCELADO'])assert.equal(inscripcionAbierta({...evento,estado},now),false);
});
test('vista de eventos usa una fuente real y exclusiva; vacío no introduce demostraciones',()=>{
  assert.deepEqual(brokerData.routes['/broker/eventos'],['rawEventos']);assert.equal(brokerData.endpoints.rawEventos.url,'/broker-panel/eventos');
  const rows=[{id:'evento-real'}];assert.equal(selectBrokerData({rawEventos:rows}).eventos,rows);
  assert.deepEqual(selectBrokerData({}).eventos,[]);
});
