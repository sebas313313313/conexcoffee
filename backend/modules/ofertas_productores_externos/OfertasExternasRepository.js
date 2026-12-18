import { QueryTypes } from 'sequelize';
import { sequelize } from '../../config/database.js';

const ofertas = 'cosechas.ofertas_productores_externos';
const productores = 'personas.productores_externos';
const ficha = 'o.id, o.variedad, o.proceso, o.cantidad_sacos, o.peso_total_kg, o.precio_kg_cop, o.imagenes_almacenamiento';
const permiteVinculacionDirecta = `o.condiciones_version = '2026-12-16' AND o.contacto_declarado ? 'numero_documento'`;
const contactoVinculacion = `o.contacto_declarado->>'numero_documento' AS numero_documento,
  o.contacto_declarado->>'telefono_movil' AS telefono_movil,
  o.contacto_declarado->>'correo_electronico' AS correo_electronico,
  o.contacto_declarado->>'nombres' AS nombres, o.contacto_declarado->>'apellidos' AS apellidos`;

const select = (sql, bind = {}, transaction) => sequelize.query(sql, {
  bind, transaction, logging: false, type: QueryTypes.SELECT,
});
const one = async (...args) => (await select(...args))[0];
const execute = (sql, bind, transaction) => sequelize.query(sql, { bind, transaction, logging: false });

export default class OfertasExternasRepository {
  transaction(work) {
    return sequelize.transaction({ logging: false }, work);
  }

  async save({ id, productorId, hash, contacto, variedad, proceso, cantidad_sacos,
    peso_total_kg, precio_kg_cop, precio_carga_cop = null, condiciones_version, imagenes_almacenamiento }, tx) {
    await execute(`INSERT INTO ${productores}
      (id, correo_electronico, nombres, apellidos, telefono_movil, departamento, municipio)
      VALUES ($productorId, $correo_electronico, $nombres, $apellidos, $telefono_movil, $departamento, $municipio)
      ON CONFLICT (correo_electronico) DO NOTHING`, { ...contacto, productorId }, tx);
    await execute(`INSERT INTO ${ofertas}
      (id, productor_externo_id, variedad, origen_departamento, origen_municipio, proceso, cantidad_sacos, peso_total_kg, precio_kg_cop,
       precio_carga_cop, contacto_declarado, condiciones_version, confirmacion_hash, imagenes_almacenamiento)
      SELECT $id, id, $variedad, $departamento, $municipio, $proceso, $cantidad_sacos, $peso_total_kg, $precio_kg_cop,
       $precio_carga_cop, $contacto, $condiciones_version, $hash, CAST($imagenes AS jsonb) FROM ${productores} WHERE correo_electronico = $correo`, {
      id, variedad, proceso, cantidad_sacos, peso_total_kg, precio_kg_cop, precio_carga_cop, condiciones_version, hash,
      contacto: JSON.stringify(contacto), correo: contacto.correo_electronico,
      imagenes: JSON.stringify(imagenes_almacenamiento),
      departamento: contacto.departamento, municipio: contacto.municipio,
    }, tx);
  }

  productorForOffer(field, value, tx) {
    // El nombre de columna proviene de llamadas internas con literales.
    return one(`SELECT p.* FROM ${productores} p JOIN ${ofertas} o ON o.productor_externo_id = p.id
      WHERE o.${field} = $value FOR UPDATE OF p`, { value }, tx);
  }

  cuentaExistente(correo, tx) {
    return one(`SELECT id FROM acceso.usuarios_sistema WHERE lower(correo_electronico) = $correo LIMIT 1`,
      { correo }, tx);
  }

  pendingProducerByEmail(correo, tx) {
    return one(`SELECT p.id,p.correo_electronico FROM ${productores} p
      WHERE p.correo_electronico=$correo AND p.caficultor_id IS NULL
        AND NOT EXISTS(SELECT 1 FROM acceso.usuarios_sistema u WHERE lower(u.correo_electronico)=p.correo_electronico)
      FOR UPDATE OF p`, { correo }, tx);
  }

  renewConfirmation(productorId, hash, tx) {
    // Solo recupera la solicitud pendiente más reciente. El vencimiento permite
    // aplicar un minuto de espera sin guardar el token original ni otra fecha.
    return one(`WITH pendiente AS (
      SELECT id FROM ${ofertas} WHERE productor_externo_id=$productorId
        AND publicada_en IS NULL AND vinculada_en IS NULL AND confirmacion_hash IS NOT NULL
      ORDER BY condiciones_aceptadas_en DESC,id DESC LIMIT 1
    ) UPDATE ${ofertas} o SET confirmacion_hash=$hash,confirmacion_vence_en=now()+interval '24 hours'
      FROM pendiente WHERE o.id=pendiente.id
        AND o.confirmacion_vence_en <= now()+interval '23 hours 59 minutes'
      RETURNING o.id`, { productorId, hash }, tx);
  }

  async publish(hash, productorId, tx) {
    const oferta = await one(`UPDATE ${ofertas} o
      SET confirmacion_hash = NULL, publicada_en = now(), vence_en = now() + interval '15 days',
          contacto_declarado = CASE WHEN ${permiteVinculacionDirecta} THEN o.contacto_declarado ELSE '{}'::jsonb END
      FROM ${ofertas} pendiente WHERE o.id = pendiente.id
        AND o.confirmacion_hash = $hash AND o.confirmacion_vence_en > now()
      RETURNING o.id, o.vence_en, pendiente.contacto_declarado`, { hash }, tx);
    if (oferta) {
      // Los datos pendientes solo pasan al perfil externo cuando se demuestra acceso al correo.
      await execute(`UPDATE ${productores} SET nombres = $nombres, apellidos = $apellidos,
        telefono_movil = $telefono_movil, departamento = $departamento, municipio = $municipio
        WHERE id = $productorId`, { ...oferta.contacto_declarado, productorId }, tx);
      return { id: oferta.id, vence_en: oferta.vence_en };
    }
  }

  empresa(usuarioId, tx) {
    return one(`SELECT id, razon_social FROM personas.empresas_exportadoras WHERE usuario_id = $usuarioId`,
      { usuarioId }, tx);
  }

  list(empresaId, offset, tx) {
    return select(`SELECT ${ficha}, o.origen_departamento AS departamento, o.origen_municipio AS municipio,
      o.publicada_en, o.vence_en, (${permiteVinculacionDirecta}) AS permite_vinculacion_directa,
      o.condiciones_version = '2026-12-16' AS fotos_clasificadas,
      CASE WHEN o.invitacion_hash IS NOT NULL AND o.invitacion_vence_en > now() THEN 'INVITADA'
           ELSE 'DISPONIBLE' END AS estado
      FROM ${ofertas} o JOIN ${productores} p ON p.id = o.productor_externo_id
      WHERE o.vinculada_en IS NULL AND p.caficultor_id IS NULL
        AND o.publicada_en IS NOT NULL AND o.vence_en > now()
        AND NOT EXISTS (SELECT 1 FROM acceso.usuarios_sistema u
                        WHERE lower(u.correo_electronico) = p.correo_electronico)
        AND ((o.empresa_id = $empresaId AND o.invitacion_vence_en > now())
             OR NOT EXISTS (SELECT 1 FROM ${ofertas} i WHERE i.productor_externo_id = p.id
                            AND i.invitacion_vence_en > now()))
      ORDER BY o.publicada_en DESC, o.id DESC LIMIT 21 OFFSET $offset`, { empresaId, offset }, tx);
  }

  reserve(id, productorId, empresaId, hash, tx) {
    return one(`UPDATE ${ofertas} o SET empresa_id = $empresaId, invitacion_hash = $hash,
        invitacion_vence_en = least(o.vence_en, now() + interval '3 days')
      WHERE o.id = $id AND o.publicada_en IS NOT NULL AND o.vence_en > now() AND o.vinculada_en IS NULL
        AND NOT EXISTS (SELECT 1 FROM ${ofertas} i WHERE i.productor_externo_id = $productorId
                        AND i.invitacion_vence_en > now()
                        AND NOT (i.id = $id AND i.empresa_id = $empresaId AND i.invitacion_hash IS NULL))
      RETURNING id, invitacion_vence_en`, { id, productorId, empresaId, hash }, tx);
  }

  reserveDirect(id, productorId, empresaId, tx) {
    return one(`UPDATE ${ofertas} o SET empresa_id = $empresaId, invitacion_hash = NULL,
        invitacion_vence_en = least(o.vence_en, now() + interval '10 minutes')
      WHERE o.id = $id AND o.publicada_en IS NOT NULL AND o.vence_en > now()
        AND o.vinculada_en IS NULL AND ${permiteVinculacionDirecta}
        AND NOT EXISTS (SELECT 1 FROM ${ofertas} i WHERE i.productor_externo_id = $productorId
          AND i.invitacion_vence_en > now()
          AND NOT (i.id = $id AND i.empresa_id = $empresaId AND i.invitacion_hash IS NULL))
      RETURNING ${contactoVinculacion}, o.invitacion_vence_en AS reserva_vence_en`, { id, productorId, empresaId }, tx);
  }

  invitation(hash, tx) {
    return one(`SELECT ${ficha}, o.empresa_id, o.invitacion_vence_en, e.usuario_id AS empresa_usuario_id, e.razon_social
      FROM ${ofertas} o JOIN personas.empresas_exportadoras e ON e.id = o.empresa_id
      WHERE o.invitacion_hash = $hash AND o.invitacion_vence_en > now()`, { hash }, tx);
  }

  async link(id, productorId, caficultorId, empresaId, tx) {
    await execute(`UPDATE ${productores} SET caficultor_id = $caficultorId WHERE id = $productorId`,
      { productorId, caficultorId }, tx);
    await execute(`UPDATE ${ofertas} SET empresa_id = COALESCE($empresaId, empresa_id), vinculada_en = now(), invitacion_hash = NULL,
      invitacion_vence_en = NULL WHERE id = $id`, { id, empresaId: empresaId || null }, tx);
    await execute(`UPDATE ${ofertas} SET contacto_declarado = '{}'::jsonb WHERE productor_externo_id = $productorId`,
      { productorId }, tx);
  }

  directReservation(id, empresaId, tx) {
    return one(`SELECT ${contactoVinculacion}, o.origen_departamento AS departamento, o.origen_municipio AS municipio
      FROM ${ofertas} o WHERE o.id = $id AND o.empresa_id = $empresaId
        AND o.invitacion_hash IS NULL AND o.invitacion_vence_en > now()
        AND o.publicada_en IS NOT NULL AND o.vence_en > now() AND o.vinculada_en IS NULL AND ${permiteVinculacionDirecta}
      FOR UPDATE`, { id, empresaId }, tx);
  }

  listReleasedPreoffers(offset, tx) {
    return select(`SELECT p.id, p.codigo_preoferta, v.nombre AS variedad, p.proceso, p.secado,
        p.cantidad_kg, p.cantidad_cargas, p.precio_esperado_cop,
        f.departamento, f.municipio, f.nombre_finca AS finca_nombre,
        concat_ws(' ', c.nombres, c.apellidos) AS caficultor_nombre,
        COALESCE(e.razon_social, 'Empresa aliada') AS empresa_origen,
        p.empresa_aliada_asignada_id, p.fecha_expiracion_oferta_libre AS vence_en
      FROM cosechas.preofertas p
      JOIN agronomia.variedades_cafe v ON v.id = p.variedad_id
      JOIN agronomia.fincas f ON f.id = p.finca_id
      JOIN personas.caficultores c ON c.id = p.caficultor_id
      LEFT JOIN personas.empresas_exportadoras e ON e.id = COALESCE(p.empresa_aliada_asignada_id, c.empresa_exportadora_id)
      WHERE p.estado = 'OFERTA_LIBRE'
        AND (p.fecha_expiracion_oferta_libre IS NULL OR p.fecha_expiracion_oferta_libre > now())
      ORDER BY p.fecha_actualizacion DESC, p.id DESC
      LIMIT 21 OFFSET $offset`, { offset }, tx);
  }

  releasePreoffer(preofertaId, empresaId, tx) {
    return one(`UPDATE cosechas.preofertas p
      SET estado = 'OFERTA_LIBRE',
          tipo_modalidad = 'LIBRE',
          empresa_aliada_asignada_id = COALESCE(p.empresa_aliada_asignada_id, $empresaId),
          fecha_expiracion_oferta_libre = now() + (COALESCE(p.dias_vigencia_oferta_libre, 15) * interval '1 day'),
          fecha_actualizacion = now()
      FROM personas.caficultores c
      WHERE p.id = $preofertaId
        AND c.id = p.caficultor_id
        AND (p.empresa_aliada_asignada_id = $empresaId OR (p.empresa_aliada_asignada_id IS NULL AND c.empresa_exportadora_id = $empresaId))
        AND p.estado NOT IN ('OFERTA_LIBRE', 'CONTRATADA', 'CANCELADA', 'EXPIRADA')
      RETURNING p.id, p.codigo_preoferta, p.estado, p.fecha_expiracion_oferta_libre`,
      { preofertaId, empresaId }, tx);
  }

  takeReleasedPreoffer(preofertaId, empresaId, tx) {
    return one(`UPDATE cosechas.preofertas p
      SET empresa_aliada_asignada_id = $empresaId,
          tipo_modalidad = 'DIRECTA',
          estado = 'OFERTA_DIRECTA_ASIGNADA',
          fecha_expiracion_oferta_libre = NULL,
          fecha_actualizacion = now()
      WHERE p.id = $preofertaId
        AND p.estado = 'OFERTA_LIBRE'
        AND (p.fecha_expiracion_oferta_libre IS NULL OR p.fecha_expiracion_oferta_libre > now())
      RETURNING p.id, p.codigo_preoferta, p.estado, p.empresa_aliada_asignada_id`,
      { preofertaId, empresaId }, tx);
  }

  nextExpired(excludedIds, tx) {
    return one(`SELECT o.id, p.correo_electronico FROM ${ofertas} o
      JOIN ${productores} p ON p.id = o.productor_externo_id
      WHERE o.vence_en <= now() AND o.vinculada_en IS NULL AND o.vencimiento_notificado_en IS NULL
        AND p.caficultor_id IS NULL AND NOT (o.id = ANY($excludedIds::uuid[]))
      ORDER BY o.vence_en, o.id LIMIT 1 FOR UPDATE OF o SKIP LOCKED`, { excludedIds }, tx);
  }

  markExpiredNotified(id, tx) {
    return execute(`UPDATE ${ofertas} SET vencimiento_notificado_en = now() WHERE id = $id`, { id }, tx);
  }
}
