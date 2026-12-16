// DTOs HTTP: no utilizar los atributos del modelo como lista de entrada.
// IDs generados, saldos, hashes y fechas de auditoría pertenecen al servidor.
const fields = value => value.trim().split(/\s+/).filter(Boolean);
const names = fields('nombres apellidos primerNombre segundoNombre primerApellido segundoApellido primer_nombre segundo_nombre primer_apellido segundo_apellido numero_documento numeroIdentificacion numero_identificacion telefono_movil telefono');
const credentials = fields('correo_electronico email correo contrasena password');
const profile = [...names, ...credentials];
export const physicalFields = fields(`codigo_analisis codigo etapa preoferta_id laboratorio_id laboratorio codigoPreoferta lote_origen codigoLote analista_nombre responsable catadorAsignado fecha_analisis fecha fechaRegistro peso_muestra_analizada_gramos peso peso_g pesoMuestra humedad_porcentaje humedad densidad_g_l densidad actividad_agua_aw aw factor_rendimiento factorRendimiento malla_18_porcentaje malla_17_porcentaje malla_16_porcentaje malla_15_porcentaje malla_14_porcentaje menor_malla_14_porcentaje defectos_primer_grupo defectos_segundo_grupo defectosPrimerGrupo defectosSegundoGrupo es_conforme estado detalle_analisis_fisico detalleAnalisisFisico trilla_id motivo_no_conformidad firma_digital_laboratorio documento_certificado_url`);
export const inspectionFields = fields(`preoferta_id asistente_tecnico_id fecha_visita modo_offline fecha_sincronizacion latitud_inspeccion longitud_inspeccion estibas_madera_presentes lugar_limpio_ventilado empaque_bolsa_hermetica tipo_empaque_hermetico humedad_pergamino_porcentaje temperatura_ambiente_c humedad_relativa_ambiente muestra_lab_extraida_gramos muestra_comercial_sellada_kg codigo_precinto_muestra_comercial fotos_evidencia resultado_inspeccion observaciones_tecnicas`);
const session = fields('codigo_sesion titulo objetivo evaluacion_fisica_id empresa_creadora_id total_muestras');
const sheet = fields('sesion_id catador_id numero_muestra puntuacion_catador_individual conclusion_catador detalle_evaluacion firma_digital_catador fecha_catacion');
const container = fields('codigo_contenedor codigo empresa_exportadora_id broker_destino_id brokerId pais_destino paisDestino puerto_embarque_colombia pais_origen puerto_destino ciudad_destino capacidad_total_kg totalKg kilos_reservados cantidad_cafe_kg publicado estado fecha_apertura fecha_cierre_reservas fecha_cierre_estimada fecha_estimada_zarpe fecha_envio fecha_real_zarpe fecha_estimada_arribo fecha_entrega_estimada fecha_real_arribo numero_bl_maritimo factura_exportacion_consolidada_nro');
const order = fields('codigo_pedido comprador_id contenedor_id pais_destino puerto_destino preoferta_id formato cantidad_unidades total_kilos precio_por_kilo_usd monto_total_usd porcentaje_anticipo monto_anticipo_usd porcentaje_saldo monto_saldo_usd estado');

export const resourceFields = {
  'usuarios-sistema': [...credentials, ...fields('rol_principal role esta_activo correo_verificado nombre_empresa company firstName lastName tipo_entidad identificacion_tributaria taxId pais_destino country ciudad city direccion_entrega address telefono_contacto phone')],
  caficultores: [...profile, ...fields('usuario_id empresa_exportadora_id tipo_documento fecha_nacimiento genero departamento municipio direccion historia url_documento_identidad url_rut')],
  catadores: [...profile, ...fields('usuario_id empresa_id laboratorio_id identificacion codigo_certificado_q_grader certificadoQ certificacion fecha_vencimiento_q_grader activo')],
  'asistentes-tecnicos': [...profile, ...fields('usuario_id empresa_id tipo_documento tarjeta_profesional profesion especialidad activo')],
  'laboratorios': [...credentials, ...fields('usuario_id empresa_id nit nombre_laboratorio nombre direccion departamento municipio certificaciones responsable_tecnico responsable telefono_contacto telefono activo')],
  'empresas-exportadoras': [...credentials, ...fields('usuario_id nit razon_social nombre_comercial nombre representante_legal representante descripcion direccion departamento municipio telefono_contacto telefono codigo_exportador_dian cuenta_bancaria_info porcentaje_comision_defecto estado_aprobacion')],
  brokers: [...profile, ...fields('usuario_id empresa_exportadora_is nombre_empresa identificacion_fiscal_pais pais_operacion pais departamento ciudad municipio direccion_bodega direccion telefono_contacto porcentaje_comision_split datos_bancarios_internacionales activo')],
  'compradores-internacionales': [...profile, ...fields('usuario_id tipo_entidad nombre_empresa empresaCompradora empresa identificacion_tributaria pais_destino pais ciudad direccion_entrega direccion telefono_contacto sitio_web activo')],
  fincas: fields('caficultor_id caficultor nombre_finca nombre departamento municipio vereda altitud_msnm altura latitud longitud area_total_hectareas areaTotal area_protegida_hectareas areaConservacion area_cafe_hectareas areaCafe area_otros_cultivos_hectareas areaOtrosCultivos tipo_manejo certificaciones historia_familiar foto_portada_url logoUrl imagenes unidadArea pais'),
  'variedades-cafe': fields('nombre especie descripcion perfil_esperado_taza activo'),
  'lotes-cultivo': fields('finca_id fincaId fincaNombre finca variedad_id variedad variedadCafe nombre_identificador nombreLote nombre numero_arboles numeroArboles edad_arboles_anos tipo_sombra tipo_manejo tipo_secado'),
  preofertas: fields('caficultor_id finca_id loteId variedad_id variedad proceso procesoCosecha proceso_postcosecha secado tipoSecado descripcion_proceso fecha_recoleccion fechaProduccion fecha_produccion fecha_almacenamiento_pos_secado cantidad_cargas cantidad_kg cantidadKg cantidad precio_esperado_cop precioEstimadoCop precio_estimado_cop tipo_modalidad empresa_aliada_asignada_id dias_vigencia_oferta_libre'),
  'inspecciones-finca': inspectionFields,
  'evaluaciones-fisicas': physicalFields,
  'sesiones-catacion': session,
  'evaluaciones-sensoriales-cva': session,
  'hojas-catacion-cva': sheet,
  'contenedores-virtuales': container,
  'pedidos-internacionales': order,
  'sacos-cafe': fields('preoferta_id precinto_id asistente_tecnico_vinculo_id numero_saco_consecutivo peso_neto_kg contenedor_id estado_saco'),
  'trazabilidad-escaneos': fields('saco_id tipo_qr latitud longitud observaciones'),
  'catalogo-errores': fields('codigo_error categoria descripcion accion_recomendada'),
  'alertas-seguridad': fields('codigo_error tipo_alerta severidad descripcion usuario_id referencia_entidad referencia_id direccion_ip coordenadas_gps'),
  'publicaciones-blog': fields('caficultor_destacado_id titulo slug extracto contenido_markdown imagen_destacada_url url_video_youtube url_evento urlEvento publicado fecha_publicacion'),
};
export const resourceAliases = { auth: 'usuarios-sistema', contenedores: 'contenedores-virtuales', pedidos: 'pedidos-internacionales', 'inspecciones-campo': 'inspecciones-finca', 'hojas-catacion': 'hojas-catacion-cva', 'payments-way': 'pagos' };

const operation = (method, path, allowed) => ({ method, path, allowed: fields(allowed) });
// Las operaciones especiales se resuelven antes que el CRUD genérico.
const operations = [
  operation('POST', /^broker-panel\/eventos$/, 'tipo titulo descripcion lugar direccion ciudad pais fecha_inicio fecha_fin cupo'),
  operation('POST', /^broker-panel\/eventos\/[^/]+\/asistentes$/, 'nombre empresa correo telefono observaciones'),
  operation('PATCH', /^broker-panel\/eventos\/[^/]+\/asistentes\/[^/]+$/, 'estado'),
  operation('PATCH', /^broker-panel\/eventos\/[^/]+\/cierre$/, 'estado'),
  operation('POST', /^broker-panel\/pedidos\/[^/]+\/envio$/, 'empresa_courier numero_guia_rastreo destinatario direccion_entrega ciudad pais fecha_envio observaciones_envio'),
  operation('POST', /^broker-panel\/pedidos\/[^/]+\/entrega$/, 'fecha_entrega recibido_por observaciones_entrega'),
  operation('POST', /^broker-panel\/muestras\/recepciones$/, 'codigo_qr'),
  operation('POST', /^inventario-precintos-qr\/[^/]+\/despacho-broker$/, 'broker_id empresa_courier numero_guia_rastreo fecha_despacho'),
  operation('POST', /^broker-panel\/muestras\/envios$/, 'destinatario items empresa_courier numero_guia_rastreo fecha_envio observaciones'),
  operation('POST', /^broker-panel\/muestras\/envios\/[^/]+\/entrega$/, 'fecha_entrega recibido_por observaciones'),
  operation('POST', /^inspecciones-finca$/, [...inspectionFields, 'token_qr_muestra_lab', 'token_qr_muestra_comercial'].join(' ')),
  operation('POST', /^inventario-precintos-qr\/validar-muestra$/, 'codigo preoferta_id'),
  operation('POST', /^usuarios-sistema\/(register|registro)$/, 'correo_electronico email correo contrasena password rol_principal role nombre_empresa company firstName lastName tipo_entidad identificacion_tributaria taxId pais_destino country ciudad city direccion_entrega address telefono_contacto phone'),
  operation('POST', /^usuarios-sistema\/login$/, 'correo_electronico email correo contrasena password'),
  operation('POST', /^usuarios-sistema\/logout$/, ''),
  operation('PUT', /^usuarios-sistema\/cambiar-password$/, 'contrasenaActual nuevaContrasena'),
  operation('POST', /^usuarios-sistema\/admin$/, resourceFields['usuarios-sistema'].join(' ')),
  operation('PATCH', /^caficultores\/[^/]+\/verificacion$/, 'estado_verificacion observaciones_verificacion'),
  operation('PATCH', /^preofertas\/[^/]+\/asignar-tecnico$/, 'asistente_tecnico_id'),
  operation('PATCH', /^preofertas\/[^/]+\/asignar-laboratorio$/, 'laboratorio_id'),
  operation('POST', /^preofertas\/[^/]+\/analisis-fisico$/, physicalFields.join(' ')),
  operation('POST', /^preofertas\/[^/]+\/asignar-catadores$/, 'catador_ids evaluacion_fisica_id'),
  operation('POST', /^preofertas\/[^/]+\/decision$/, 'decision motivo precio_kg_cop empaque_kg instrucciones_empaque trm_cop fecha_trm'),
  operation('PATCH', /^(preofertas|contenedores-virtuales|pedidos-internacionales)\/[^/]+\/estado$/, 'estado'),
  operation('POST', /^ofertas-publicas\/[^/]+\/comprar$/, 'cantidad_sacos puerto_destino'),
  operation('POST', /^sesiones-catacion\/codigo\/[^/]+\/asignar-qr$/, ''),
  operation('POST', /^sesiones-catacion\/[^/]+\/resultado$/, 'puntuacion_catador conclusion_catador detalle_evaluacion'),
  operation('POST', /^hojas-catacion-cva\/ingestar-json$/, 'catador_id payload evaluacion evaluacion_fisica_id puntuacion_catador'),
  operation('POST', /^inventario-precintos-qr\/lotes$/, 'cantidad tipo_precinto'),
  operation('POST', /^inventario-precintos-qr\/entregas$/, 'precinto_ids asistente_tecnico_id'),
  operation('POST', /^inventario-precintos-qr\/vincular-saco$/, 'token_qr_externo preoferta_id peso_neto_kg'),
  operation('PATCH', /^inventario-precintos-qr\/vinculos\/[^/]+$/, 'preoferta_id peso_neto_kg'),
  operation('PATCH', /^inventario-precintos-qr\/[^/]+\/anular$/, 'motivo'),
  operation('POST', /^sacos-cafe\/canjear-qr-interno$/, 'token_qr_interno latitud longitud'),
  operation('POST', /^trazabilidad-escaneos\/laboratorio\/[^/]+\/analisis$/, physicalFields.join(' ')),
  operation('POST', /^contenedores-virtuales\/[^/]+\/ofertas$/, 'pedido_ids'),
  operation('POST', /^contenedores-virtuales\/[^/]+\/autorizar-zarpe$/, ''),
  operation('PUT', /^trillas\/preoferta\/[^/]+\/recepcion$/, 'pesoRecibido laboratorioId observaciones'),
  operation('PUT', /^trillas\/preoferta\/[^/]+\/preparacion$/, 'malla empaqueKg norma excelsoKg pasillasKg observaciones consolidar'),
  operation('POST', /^trillas\/[^/]+\/evaluacion$/, physicalFields.join(' ')),
  operation('PATCH', /^alertas-seguridad\/[^/]+\/resolver$/, 'resolucion_nota'),
  operation('POST', /^web-push\/subscription$/, 'subscription'),
  operation('DELETE', /^web-push\/subscription$/, 'endpoint'),
  operation('POST', /^web-push\/test$/, 'endpoint'),
  operation('POST', /^qr\/generate$/, 'data size colorDark colorLight logoSvg logoUrl logoSizeRatio'),
  operation('POST', /^qr\/batch$/, 'items size colorDark colorLight logoUrl'),
  operation('POST', /^imagenes$/, 'imagen tipo'),
  operation('POST', /^pagos\/checkout-session$/, 'comprador items clientTotalCOP'),
  operation('POST', /^pagos\/procesar-tarjeta$/, 'checkoutToken orderNumber signature tokenizedCard pedidoId tipoEtapaPago'),
  // La firma existente se calcula sobre estos cuatro valores, no sobre JSON crudo.
  operation('POST', /^pagos\/webhook\/paymentsway$/, 'orderNumber amountCOP status externalTransactionId signature'),
  operation('POST', /^ofertas-productores-externos$/, 'nombres apellidos correo_electronico telefono_movil numero_documento departamento municipio variedad proceso cantidad_sacos peso_total_kg precio_kg_cop precio_carga_cop condiciones_version acepta_condiciones captcha imagenes_almacenamiento'),
  operation('POST', /^ofertas-productores-externos\/(confirmar|invitacion)$/, 'token'),
  operation('POST', /^ofertas-productores-externos\/reenviar-confirmacion$/, 'correo_electronico captcha'),
  operation('POST', /^ofertas-productores-externos\/invitacion\/aceptar$/, 'token captcha tipo_documento numero_documento genero contrasena'),
  operation('POST', /^ofertas-productores-externos\/liberadas\/[^/]+\/(liberar|aceptar)$/, ''),
  operation('POST', /^ofertas-productores-externos\/[^/]+\/(invitar|preparar-aceptacion)$/, ''),
  operation('POST', /^ofertas-productores-externos\/[^/]+\/aceptar$/, 'contrasena'),
];

export function requestFields(method, path) {
  const parts = path.replace(/^\/api\//i, '').replace(/\/+$/, '').split('/');
  parts[0] = resourceAliases[parts[0]] || parts[0];
  const normalized = parts.join('/');
  const match = operations.find(item => item.method === method && item.path.test(normalized));
  if (match) return match.allowed;
  // El servicio restringe el estado inicial a OFERTA_LIBRE/OFERTA_DIRECTA_ASIGNADA.
  if (method === 'POST' && normalized === 'preofertas') return [...resourceFields.preofertas, 'estado', 'analisis_adjuntos'];
  if (method === 'POST' && normalized === 'fincas') return [...resourceFields.fincas, 'certificacion_pdf'];
  if (method === 'DELETE') return [];
  const generic = (method === 'POST' && parts.length === 1)
    || (['PUT', 'PATCH'].includes(method) && parts.length === 2);
  return generic ? resourceFields[parts[0]] : undefined;
}
