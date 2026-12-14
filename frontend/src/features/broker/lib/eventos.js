export const TIPOS_EVENTO={EVENTO:'Evento',MESA_CATACION:'Mesa de catación'};
export const ESTADOS_ASISTENTE={INSCRITO:'Inscrito',ASISTIO:'Asistió',NO_ASISTIO:'No asistió',RETIRADO:'Inscripción retirada'};
export const fechaEvento=value=>value ? new Intl.DateTimeFormat('es-CO',{
  dateStyle:'medium',timeStyle:'short',timeZone:'America/Bogota',
}).format(new Date(value)) : 'Sin registrar';
export function estadoEvento(evento,now=Date.now()) {
  if(evento.estado==='CANCELADO')return 'Cancelado';
  if(evento.estado==='FINALIZADO')return 'Finalizado';
  if(Date.parse(evento.fecha_fin)<=now)return 'Pendiente de cierre';
  return Date.parse(evento.fecha_inicio)<=now?'En curso':'Programado';
}
export const inscripcionAbierta=(evento,now=Date.now())=>evento.estado==='PROGRAMADO' && Date.parse(evento.fecha_fin)>now;
export function eventoPayload(values) {
  const {tipo,titulo,descripcion,lugar,direccion,ciudad,pais,fecha_inicio,fecha_fin,cupo}=values;
  return {tipo,titulo,descripcion,lugar,direccion,ciudad,pais,
    fecha_inicio:new Date(`${fecha_inicio}-05:00`).toISOString(),
    fecha_fin:new Date(`${fecha_fin}-05:00`).toISOString(),cupo:cupo===''?null:Number(cupo)};
}
export function asistentePayload(values) {
  const {nombre,empresa,correo,telefono,observaciones}=values;
  return {nombre,empresa,correo:correo.trim().toLowerCase()||null,telefono:telefono.trim()||null,observaciones};
}
