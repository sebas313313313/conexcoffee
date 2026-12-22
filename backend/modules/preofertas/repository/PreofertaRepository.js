import BaseRepository from '../../baseRepository.js';
import Preoferta from '../Preoferta.js';
import { QueryTypes } from 'sequelize';
import { sequelize } from '../../../config/database.js';

class PreofertaRepository extends BaseRepository {
  constructor() {
    super(Preoferta);
  }

  async findByCodigo(codigo) {
    return await this.model.findOne({
      where: { codigo_preoferta: codigo }
    });
  }

  async findByCaficultorId(caficultorId) {
    return await this.model.findAll({
      where: { caficultor_id: caficultorId }
    });
  }

  findFincasAsignadas(ids, tecnicoId) {
    if (!ids.length) return [];
    return sequelize.query(`SELECT p.id,
      CASE WHEN f.id IS NOT NULL THEN jsonb_build_object(
        'id',f.id,'nombre_finca',f.nombre_finca,'municipio',f.municipio,
        'departamento',f.departamento,'vereda',f.vereda,'latitud',f.latitud,'longitud',f.longitud
      ) END AS finca_asignada,
      jsonb_build_object('id',c.id,'nombres',c.nombres,'apellidos',c.apellidos) AS productor_asignado
      FROM cosechas.preofertas p
      JOIN personas.caficultores c ON c.id=p.caficultor_id
      LEFT JOIN agronomia.fincas f ON f.id=p.finca_id AND f.caficultor_id=p.caficultor_id
      WHERE p.id IN (:ids) AND p.asistente_tecnico_id=:tecnicoId`, {
      replacements: { ids, tecnicoId }, type: QueryTypes.SELECT,
    });
  }

  async findLandingPrice(userId, transaction) {
    const [reference] = await sequelize.query(`SELECT o.variedad, o.precio_carga_cop IS NULL AS convertido,
      COALESCE(o.precio_carga_cop, o.precio_kg_cop * 125)::numeric AS precio_carga_cop
      FROM cosechas.ofertas_productores_externos o
      JOIN personas.productores_externos p ON p.id = o.productor_externo_id
      JOIN personas.caficultores c ON c.id = p.caficultor_id
      WHERE c.usuario_id = $userId AND o.vinculada_en IS NOT NULL AND o.publicada_en IS NOT NULL
      ORDER BY o.vinculada_en DESC, o.id DESC LIMIT 1`, {
      type: QueryTypes.SELECT, bind: { userId }, transaction, logging: false,
    });
    return reference ?? null;
  }

  async saveAnalysisFiles(preofertaId, files, transaction) {
    for (const file of files) {
      await sequelize.query(`INSERT INTO cosechas.preoferta_analisis_adjuntos
        (preoferta_id, tipo, nombre, contenido_tipo, contenido)
        VALUES ($preofertaId, $tipo, $nombre, $contenidoTipo, $contenido)`, {
        bind: { preofertaId, ...file }, transaction, logging: false,
      });
    }
  }

  findAnalysisFiles(preofertaId, userId, tipo = null, transaction) {
    const attributes = tipo ? 'a.tipo, a.nombre, a.contenido_tipo, a.contenido' : 'a.tipo, a.nombre';
    return sequelize.query(`SELECT ${attributes} FROM cosechas.preoferta_analisis_adjuntos a
      JOIN cosechas.preofertas p ON p.id = a.preoferta_id
      JOIN personas.caficultores c ON c.id = p.caficultor_id
      WHERE a.preoferta_id = $preofertaId AND c.usuario_id = $userId
        AND ($tipo::varchar IS NULL OR a.tipo = $tipo)
      ORDER BY a.tipo`, { type: QueryTypes.SELECT, bind: { preofertaId, userId, tipo }, transaction, logging: false });
  }
}

export default PreofertaRepository;
