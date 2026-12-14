# Panel real del broker · primera capa

Rutas de solo lectura, autenticadas, bajo `/api/broker-panel`:

- `/preofertas`: origen y avance de las preofertas de la empresa vinculada al broker. Solo expone puntaje final cuando todos los catadores asignados han terminado.
- `/ofertas`: preofertas vinculadas a esa empresa y ofertas libres vigentes, incluidas las de otras empresas. Conserva el estado de preoferta hasta su publicación; las publicaciones usan el precio y stock del catálogo oficial.
- `/ofertas/:id`: ficha completa en modo de consulta: productor, finca, galería y portada, contacto de empresa, inspección, análisis físico, hojas de catación y condiciones comerciales. Revalida el acceso por empresa o condición de oferta libre no vencida. No expone permisos de asignación ni de decisión.
- `/contenedores`: contenedores asignados al broker y pertenecientes a su empresa; admite `page` y `limit`.
- `/pedidos`: pedidos vinculados a esos contenedores, incluyendo su estado financiero persistido.
- `/compradores`: compradores de esos pedidos. No es un directorio global de prospectos.

El perfil se resuelve por el usuario autenticado y debe estar activo y vinculado a una empresa. Los parámetros del navegador no pueden seleccionar otro broker ni otra empresa. Los pedidos todavía sin contenedor quedan fuera de este panel; su asignación comercial debe definirse en una capa posterior.

El broker contacta por fuera de la plataforma. Consultar la ficha no registra interés, no notifica, no compra ni reserva café. Las rutas antiguas de escritura de preofertas y creación de pedidos también excluyen al rol broker. Los componentes de informe de laboratorio se comparten con la empresa para conservar las mismas mediciones, grupos y gráficas, sin habilitar sus acciones.

El frontend inicia las colecciones vacías, propaga errores reales y no lee las antiguas claves de demostración de localStorage. Los eventos siguen pendientes de habilitación. Las cifras de pedidos representan importes contratados, no recaudación ni comisiones liquidadas. La cartera de compradores muestra únicamente pedidos cuyo estado registra anticipo o pago completo.

Las consultas del panel no requieren migración. El banco de muestras necesita la preparación descrita debajo, mediante JavaScript y sin archivos `.sql`. Verificación de consultas:

```text
node --test tests/broker-panel.test.js tests/broker-empresa.test.js
node scripts/verify-broker-panel.js
```

La segunda comprobación contrasta relaciones existentes en PostgreSQL, solo en lectura. Se necesitan brokers activos vinculados a empresas para ejecutarla.

## Banco a granel y envíos de muestras

Preparar con `npm run db:migrate:banco-muestras-broker`. Crea `logistica.banco_muestras_broker`, `logistica.despachos_muestras_broker` y `logistica.despacho_muestras_items`. Conserva la tabla anterior `logistica.envios_muestras_broker`, destinada a envíos de paquetes; no transforma esos registros en café a granel.

- `GET /muestras`: recepciones y saldo en gramos del broker/empresa autenticados.
- `POST /muestras/recepciones`: únicamente `{ codigo_qr }`. El servidor resuelve el envío, café, peso, guía y destinatario; registra la fecha de recepción con su propio reloj.
- `GET /muestras/envios`: guías, destinatarios, cafés, fechas y seguimiento.
- `POST /muestras/envios`: destinatario y uno o varios cafés del banco; cantidad entera de paquetes de 130–150 g, mensajería, guía y fecha real de envío. Admite contactos sin cuenta. Si se vincula un comprador existente, debe pertenecer a los pedidos del broker. La dirección y los datos de contacto quedan como instantánea del envío; no alteran el perfil del comprador.
- `POST /muestras/envios/:id/entrega`: fecha real de entrega, persona que recibió y observaciones. Conserva además usuario y fecha del registro; no permite sobrescribir una entrega completada.

El envío descuenta saldo una sola vez, incluyendo todos sus cafés en la misma transacción. El servicio bloquea las recepciones por ID antes de verificar el saldo y PostgreSQL también impide sobregiros o vincular existencias de otro broker. Las referencias de recepción y guías de envío tienen controles de duplicados. No hay edición ni borrado de movimientos desde la API. Las fechas deben seguir recepción → envío → entrega y no pueden ser futuras (salvo un minuto de tolerancia de reloj).

Verificación: `node --test tests/broker-muestras.test.js` y `node scripts/verify-banco-muestras-broker.js`. La segunda utiliza savepoints dentro de una transacción exterior que se revierte al terminar; no conserva datos de demostración.

### Recepción segura por QR de la bolsa

Ejecutar `npm run db:migrate:recepcion-qr-broker`; incluye la preparación del banco. Conserva las recepciones manuales históricas sin inventarles una asociación a un precinto. Las recepciones nuevas requieren un envío de origen autorizado y la base de datos impide omitirlo.

La empresa abre **Empresa → Precintos**, elige el precinto de la muestra **COMERCIAL** ya vinculado a la inspección y utiliza **Despachar al broker**. Registra broker activo de su empresa, transportadora, guía y fecha. `POST /api/inventario-precintos-qr/:id/despacho-broker` toma el peso de la inspección y asigna el precinto una sola vez; no acepta pesos ni identidades de café proporcionados por el navegador.

El broker abre **Banco de muestras → Recibir bolsa por QR**. La cámara registra la recepción automáticamente; también admite un lector QR externo o el enlace leído. Se verifica token externo, tipo MUESTRA, destino COMERCIAL, estado del precinto, empresa y broker destinatario. No se acepta el serial escrito como sustituto del QR. La recepción es atómica: registra el saldo y consume el envío en la misma transacción. Los índices únicos por precinto y envío protegen frente a reintentos; otra lectura no vuelve a sumar café.

El QR identifica el registro y controla su uso; no certifica por sí mismo que el precinto físico no se haya dañado o copiado. La interfaz indica revisar que la bolsa llegue con el precinto intacto. La cámara requiere HTTPS o localhost y permiso del navegador.

### Envío local y entrega de pedidos

Preparación: `npm run db:migrate:entregas-pedidos-broker`. Crea `logistica.entregas_pedidos_broker` sin modificar el enum ni los estados de `finanzas.pedidos_internacionales`.

`POST /api/broker-panel/pedidos/:id/envio` registra el envío del pedido completo con transportadora, guía, destinatario, dirección, ciudad, país, fecha y observaciones opcionales. `POST /api/broker-panel/pedidos/:id/entrega` registra fecha, quién recibió y observaciones opcionales. El usuario y las fechas de auditoría se toman de la sesión y del servidor. Ambos endpoints exigen broker activo y pedido asignado a un contenedor de su empresa y de su broker.

Solo se admite un envío y una entrega por pedido. Los datos del envío quedan conservados al entregar y una entrega registrada no puede reescribirse. Las operaciones bloquean pedido y contenedor dentro de la transacción; se rechazan pedidos cancelados, reembolsados o sustituidos y fechas futuras o anteriores al movimiento previo.

La entrega exige que la suma de pagos `EXITOSO` positivos registrados en `finanzas.transacciones_pagos` cubra el total. Un estado marcado como pagado sin transacciones suficientes no autoriza la entrega. Tampoco cuentan pagos fallidos. Esta comprobación existe en servicio y trigger de base de datos. El envío puede registrarse antes del pago final; no altera la contabilidad ni marca automáticamente el pedido como pagado. El GET de pedidos incluye pagos confirmados, saldo pendiente y seguimiento local; la interfaz diferencia pago de envío y entrega.

Pruebas: `node --test tests/broker-pedidos.test.js` y `npm run test:entregas-pedidos-broker`. La segunda usa transacciones y savepoints con rollback, sin conservar movimientos de prueba.

### Eventos y mesas de catación comerciales

Preparación: `npm run db:migrate:eventos-broker`. Crea `comunicacion.eventos_broker` y `comunicacion.asistentes_eventos_broker` mediante migración JavaScript. Estas actividades comerciales son independientes de las sesiones y hojas de evaluación del laboratorio.

Todos los endpoints requieren sesión de broker activo con empresa. La propiedad se obtiene del perfil autenticado; los IDs de broker, empresa y usuarios de auditoría nunca se reciben del formulario. Consultas y mutaciones se limitan simultáneamente a broker y empresa.

| Método | Ruta bajo `/api/broker-panel` | Operación |
| --- | --- | --- |
| GET | `/eventos` | Agenda con recuentos de participantes y asistentes presentes |
| POST | `/eventos` | Crear `EVENTO` o `MESA_CATACION` |
| GET | `/eventos/:id` | Detalle con asistentes |
| POST | `/eventos/:id/asistentes` | Inscribir contacto con o sin cuenta |
| PATCH | `/eventos/:id/asistentes/:asistenteId` | Registrar `INSCRITO`, `ASISTIO`, `NO_ASISTIO` o `RETIRADO` |
| PATCH | `/eventos/:id/cierre` | Finalizar o cancelar preservando registros |

Una actividad contiene título, descripción opcional, lugar, dirección, ciudad, país, inicio, fin y cupo opcional. Las fechas se almacenan como instantes `timestamptz`; la interfaz identifica explícitamente el horario de Colombia (America/Bogota) para entrada y lectura. Se exige inicio actual/futuro y fin posterior. El cupo vacío es `null`, sin límite.

Los asistentes requieren nombre y al menos correo o teléfono; empresa y observaciones son opcionales. No se requiere cuenta de comprador. Correo y teléfono no se repiten dentro del mismo evento, mediante índices únicos; un contacto sí puede participar en distintas actividades. Un retirado se reactiva desde su registro original. El cupo se valida al inscribir y reactivar, bloqueando la fila del evento en la transacción para serializar cambios simultáneos.

La inscripción cierra al llegar la hora de fin o cerrar la actividad. Se marca presencia o ausencia desde el inicio. Finalizar exige que haya pasado la hora de fin y no queden inscripciones sin resolver; tanto finalizar como cancelar bloquean nuevas inscripciones y cambios de asistencia. No hay borrado ni se envían invitaciones por correo: se registra la gestión realizada por el broker. Las fechas y usuarios de registro, última actualización de asistencia y cierre quedan en la base.

Verificación: `node --test tests/broker-eventos.test.js` y `npm run test:eventos-broker`. La segunda comprueba el flujo en PostgreSQL con rollback de todos los eventos y contactos de prueba.
