import BrokerPanelService from './BrokerPanelService.js';
import {eventoError,eventoId,eventoInput,asistenteInput,estadoAsistenteInput,cierreEventoInput} from './eventosInput.js';

export default class BrokerEventosService extends BrokerPanelService {
  async evento(id,actor,transaction,lock=false) {
    eventoId(id);
    const perfil=await this.perfil(actor,transaction);
    const [evento]=await this.rows(`SELECT e.* FROM comunicacion.eventos_broker e
      WHERE e.id=:id AND e.broker_id=:broker AND e.empresa_id=:empresa ${lock?'FOR UPDATE':''}`,
      {id,broker:perfil.id,empresa:perfil.empresa_id},transaction);
    if(!evento)throw eventoError('Este evento no está disponible para tu broker',404);
    return evento;
  }
  async listar(actor) {
    const perfil=await this.perfil(actor);
    return this.rows(`SELECT e.*,count(a.id)::integer AS registrados,
      count(a.id) FILTER (WHERE a.estado<>'RETIRADO')::integer AS participantes,
      count(a.id) FILTER (WHERE a.estado='ASISTIO')::integer AS asistentes_presentes
      FROM comunicacion.eventos_broker e LEFT JOIN comunicacion.asistentes_eventos_broker a ON a.evento_id=e.id
      WHERE e.broker_id=:broker AND e.empresa_id=:empresa GROUP BY e.id ORDER BY e.fecha_inicio DESC,e.id`,
      {broker:perfil.id,empresa:perfil.empresa_id});
  }
  async crear(input,actor) {
    const dto=eventoInput(input);
    return this.db.transaction(async transaction=>{
      const perfil=await this.perfil(actor,transaction);
      const [evento]=await this.rows(`INSERT INTO comunicacion.eventos_broker
        (broker_id,empresa_id,tipo,titulo,descripcion,lugar,direccion,ciudad,pais,fecha_inicio,fecha_fin,cupo,creado_por)
        VALUES (:broker,:empresa,:tipo,:titulo,:descripcion,:lugar,:direccion,:ciudad,:pais,:fecha_inicio,:fecha_fin,:cupo,:usuario) RETURNING *`,
        {broker:perfil.id,empresa:perfil.empresa_id,tipo:dto.tipo,titulo:dto.titulo,descripcion:dto.descripcion||null,lugar:dto.lugar,
          direccion:dto.direccion,ciudad:dto.ciudad,pais:dto.pais,fecha_inicio:dto.fecha_inicio,fecha_fin:dto.fecha_fin,cupo:dto.cupo,usuario:actor.id},transaction);
      return evento;
    });
  }
  async detalle(id,actor) {
    return this.db.transaction(async transaction=>{
      const evento=await this.evento(id,actor,transaction);
      const asistentes=await this.rows(`SELECT * FROM comunicacion.asistentes_eventos_broker
        WHERE evento_id=:id ORDER BY registrado_en,id`,{id},transaction);
      return {...evento,asistentes};
    });
  }
  async cupo(evento,transaction) {
    if(evento.cupo==null)return;
    const [row]=await this.rows(`SELECT count(*)::integer AS total FROM comunicacion.asistentes_eventos_broker
      WHERE evento_id=:id AND estado<>'RETIRADO'`,{id:evento.id},transaction);
    if(row.total>=evento.cupo)throw eventoError('El evento ya alcanzó su cupo de participantes',409);
  }
  async registrar(id,input,actor) {
    const dto=asistenteInput(input);
    try {
      return await this.db.transaction(async transaction=>{
        const evento=await this.evento(id,actor,transaction,true);
        if(evento.estado!=='PROGRAMADO' || Date.parse(evento.fecha_fin)<=Date.now())throw eventoError('Las inscripciones de este evento están cerradas',409);
        await this.cupo(evento,transaction);
        const [asistente]=await this.rows(`INSERT INTO comunicacion.asistentes_eventos_broker
          (evento_id,nombre,empresa,correo,telefono,observaciones,registrado_por)
          VALUES (:id,:nombre,:empresa,:correo,:telefono,:observaciones,:usuario) RETURNING *`,
          {id,nombre:dto.nombre,empresa:dto.empresa||null,correo:dto.correo||null,telefono:dto.telefono||null,observaciones:dto.observaciones||null,usuario:actor.id},transaction);
        return asistente;
      });
    } catch(error) {
      if(error.original?.code==='23505')throw eventoError('Ya hay un asistente registrado con ese correo o teléfono en este evento',409);
      throw error;
    }
  }
  async asistencia(id,asistenteId,input,actor) {
    eventoId(asistenteId);
    const {estado}=estadoAsistenteInput(input);
    return this.db.transaction(async transaction=>{
      const evento=await this.evento(id,actor,transaction,true);
      if(evento.estado!=='PROGRAMADO')throw eventoError('El evento está cerrado; su asistencia ya no se puede modificar',409);
      const [asistente]=await this.rows(`SELECT * FROM comunicacion.asistentes_eventos_broker
        WHERE id=:asistente AND evento_id=:id FOR UPDATE`,{id,asistente:asistenteId},transaction);
      if(!asistente)throw eventoError('El asistente no pertenece a este evento',404);
      if(asistente.estado===estado)return asistente;
      if(['ASISTIO','NO_ASISTIO'].includes(estado) && Date.parse(evento.fecha_inicio)>Date.now())throw eventoError('Registra la asistencia a partir del inicio del evento',409);
      if(asistente.estado==='RETIRADO' && estado!=='RETIRADO')await this.cupo(evento,transaction);
      if(estado==='INSCRITO' && Date.parse(evento.fecha_fin)<=Date.now())throw eventoError('Las inscripciones de este evento están cerradas',409);
      const [result]=await this.rows(`UPDATE comunicacion.asistentes_eventos_broker
        SET estado=:estado,actualizado_por=:usuario,actualizado_en=clock_timestamp()
        WHERE id=:asistente AND evento_id=:id RETURNING *`,{estado,usuario:actor.id,asistente:asistenteId,id},transaction);
      return result;
    });
  }
  async cerrar(id,input,actor) {
    const {estado}=cierreEventoInput(input);
    return this.db.transaction(async transaction=>{
      const evento=await this.evento(id,actor,transaction,true);
      if(evento.estado!=='PROGRAMADO')throw eventoError('Este evento ya está cerrado',409);
      if(estado==='FINALIZADO') {
        if(Date.parse(evento.fecha_fin)>Date.now())throw eventoError('Espera a la hora de fin para finalizar el evento',409);
        const [pending]=await this.rows(`SELECT count(*)::integer AS total FROM comunicacion.asistentes_eventos_broker
          WHERE evento_id=:id AND estado='INSCRITO'`,{id},transaction);
        if(pending.total>0)throw eventoError('Marca la asistencia o el retiro de todos los inscritos antes de finalizar',409);
      }
      const [result]=await this.rows(`UPDATE comunicacion.eventos_broker SET estado=:estado,
        cerrado_por=:usuario,cerrado_en=clock_timestamp() WHERE id=:id RETURNING *`,{id,estado,usuario:actor.id},transaction);
      return result;
    });
  }
}
