# Vinculación de caficultores con empresas en conex5

## Galería y portada de fincas

Ejecutar `npm run db:migrate:galeria-fincas` y reiniciar el backend. Agrega el
arreglo `imagenes` y conserva cada portada existente como imagen de la galería.
Cada finca admite hasta 8 imágenes, con una portada perteneciente a la galería.
Las nuevas imágenes se comprimen a WebP; la base guarda únicamente sus URLs.

## Áreas editables de finca

Ejecutar `npm run db:migrate:areas-finca` y reiniciar el backend. Agrega campos
opcionales para áreas de café y otros cultivos, sin inventar una distribución
para los registros históricos. La edición valida que café, otros cultivos y
conservación no superen el área total. No requiere archivos SQL externos.

## Contenedores y trilla persistidos

Ejecutar `npm run db:migrate:contenedores-trilla` desde backend y reiniciar el servidor.
El script JavaScript es independiente y no requiere subir archivos `.sql`.

La empresa prepara ofertas publicadas (`OFERTA_PUBLICADA`) y los registros históricos
aceptados (`CONTRATADA`). Registra recepción,
asigna un laboratorio de su empresa y espera la segunda evaluación en la pantalla de
Análisis físico del laboratorio. Después registra trilla, excelso, pasillas, malla,
norma y empaque, y consolida el lote. El comprador compra una cantidad entera de sacos
de ese empaque; la empresa asigna cada pedido al contenedor del mismo país y puerto.
Una oferta puede abastecer varios pedidos y contenedores, sin exceder el excelso. La carga física se
calcula con el excelso real, en `kilos_carga`; `kilos_reservados` conserva su significado
comercial. El backend bloquea sobrecarga, duplicados y cambios de una trilla ya asignada.

Las recepciones antiguas de `localStorage` no se importan automáticamente: pueden
contener datos ficticios y no tienen confirmación del laboratorio. Los contenedores
existentes quedan ocultos hasta que se revisen y carguen con ofertas trilladas.
No se convierten automáticamente pesos reservados ni datos de prueba en carga real.

Rutas principales:

- `GET /api/trillas` (empresa: café aceptado; laboratorio: recepciones asignadas).
- `PUT /api/trillas/preoferta/:id/recepcion`.
- `POST /api/trillas/:id/evaluacion` (laboratorio asignado).
- `PUT /api/trillas/preoferta/:id/preparacion` (`consolidar: true` al terminar).
- `GET/POST /api/contenedores-virtuales` y `GET/PUT/DELETE /api/contenedores-virtuales/:id`.
- `POST /api/contenedores-virtuales/:id/ofertas` con `pedido_ids`.
- `DELETE /api/contenedores-virtuales/:id/ofertas/:pedidoId`.
- `PATCH /api/contenedores-virtuales/:id/estado` para cerrar/reabrir carga y preparar puerto.

La publicación se modifica con `PUT { publicado: boolean }`. Un contenedor vacío no
puede publicarse. Retirar un pedido de la carga conserva su compra y reserva, y permite
asignarlo a otro contenedor del mismo destino. Solo se pueden eliminar
contenedores vacíos, ocultos, abiertos y sin historial de pedidos.

Verificación transaccional contra PostgreSQL: `npm run test:contenedores-trilla`.
Todos los registros de esa prueba se revierten al terminar.
Prueba simultánea: `npm run test:logistica-concurrency`. Crea fixtures temporales
identificados como pruebas, comprueba las asignaciones desde transacciones distintas
y los elimina al finalizar, sin modificar las ofertas reales.

Los archivos `.sql` son copias locales y están excluidos de Git. Para preparar otra
base con los cambios de asignación y calidad, ejecutar desde `backend`, en este orden:

```sh
npm run db:migrate:preoferta-tecnico
npm run db:migrate:flujo-preoferta
npm run db:migrate:detalle-analisis-fisico
```

Estos tres scripts JavaScript contienen las migraciones y no necesitan los archivos
`.sql` locales. No se ejecutan automáticamente al iniciar el servidor.

## Catación por grupos

El formulario evalúa cinco grupos de cinco tazas. Cada grupo conserva un conjunto de
respuestas para las ocho fases sensoriales y su propia uniformidad y defectos.
Se completa un grupo antes de avanzar al siguiente. El detalle se guarda en
`hojas_catacion_cva.detalle_evaluacion` con `version: 2`, `estructura: "5_GRUPOS_DE_5_TAZAS"`
y cinco entradas en `grupos`. Cada entrada incluye `cantidad_tazas: 5`, sus respuestas,
fases confirmadas, uniformidad y puntuación. No se crean 25 formularios individuales.
No requiere otra migración: utiliza el JSONB de la migración 006. Los detalles de
versiones anteriores se conservan sin reinterpretar las tazas como grupos.

## Formulario de análisis físico de tres fases

Ejecutar `npm run db:migrate:detalle-analisis-fisico` y reiniciar el backend.
`007_detalle_analisis_fisico.sql` conserva en JSONB los pesos de almendra, defectos
y mallas del formulario completo. Los porcentajes siguen en sus columnas existentes.
La creación desde una preoferta pendiente o un QR y la edición usan el mismo formulario.

## Flujo preoferta → AT → laboratorio → catación → decisión

Ejecutar `npm run db:migrate:flujo-preoferta` y reiniciar el backend. La migración
`006_flujo_preoferta_calidad.sql` agrega laboratorio asignado, motivo/fecha de decisión
y detalle JSON de las respuestas del catador; no inventa análisis ni resultados.
En Empresa → Preofertas, después del AT se habilita “Asignar laboratorio”. El laboratorio
recibe la preoferta en Análisis físico, registra las mediciones y asigna uno o varios
catadores activos de su laboratorio. Cada catador guarda una hoja individual. Los estados
del flujo se calculan a partir de las asignaciones y resultados persistidos; una puntuación
global parcial no habilita la publicación. Cuando todos terminan, la empresa puede
publicar o no publicar la misma preoferta. Publicarla la incorpora a Ofertas sin duplicarla.

## Ofertas públicas y compra por sacos

### Configuración al publicar

Ejecutar `npm run db:migrate:configuracion-publicacion` después de la migración de
ofertas públicas y reiniciar el backend. Conserva las ofertas y precios ya publicados.
La pantalla independiente `/empresa/configurar-oferta` se retiró; la ruta antigua
redirige a `/empresa/pre-ofertas`.

La acción Publicar reúne informe de laboratorio y configuración comercial: precio
COP/kg, conversión a USD/kg, TRM con fecha, empaque e instrucciones. Todo se guarda en
`cosechas.ofertas_publicadas`, junto con el peso de referencia utilizado al configurar.
Los totales y sacos se calculan a partir de esos valores, no se aceptan como importes
autoritativos enviados por el cliente. El backend consulta la TRM oficial vigente de
Datos Abiertos Colombia (dataset `32sa-8pi3`), comparte la consulta concurrente y la
mantiene en caché diez minutos. Si no hay TRM válida, se bloquea la publicación.

`GET /api/preofertas/trm-vigente` entrega la tasa a la empresa autenticada. Publicar
envía `decision: PUBLICAR`, `precio_kg_cop`, `empaque_kg` e `instrucciones_empaque`
opcionales, junto con `trm_cop` y `fecha_trm` para detectar cambios entre vista y guardado.
La tasa y el USD final se validan/calculan en el servidor. Catálogo y pedidos utilizan
ese USD congelado; no cambia automáticamente con la TRM de otros días. La trilla
respeta el empaque publicado. Los borradores antiguos de localStorage no se importan
ni publican automáticamente.

Después de las migraciones anteriores y `db:migrate:contenedores-trilla`, ejecutar
`npm run db:migrate:ofertas-publicas` y reiniciar el backend. Es un script JavaScript
independiente; no necesita archivos `.sql`. No publica ni convierte datos históricos
automáticamente. La decisión de Empresa acepta `PUBLICAR` (con precio COP/kg y empaque;
el servidor obtiene el precio USD/kg como se describe arriba)
o `NO_PUBLICAR`, y conserva los resultados de laboratorio de la preoferta original.

El catálogo público está en `/ofertas` y el comprador lo encuentra también en
`/comprador/ofertas`. Se publica tras la catación; la compra se habilita cuando la
trilla confirma kilos finales y empaque de 25, 35 o 70 kg. El stock comercial es el
número de sacos completos del excelso menos las unidades de pedidos activos; los kilos
restantes de un saco incompleto no se venden como sacos. Se bloquea la preoferta durante
la compra para evitar sobreventa. El precio, peso, identidad y país del comprador se
obtienen del servidor; el comprador indica cantidad entera y puerto de destino.

Los pedidos nacen pendientes de anticipo y sin contenedor. Empresa ve los pedidos
en Contenedores y solo puede cargarlos en un destino coincidente. La capacidad se
calcula con los kilos de esos pedidos, no con el lote completo. Las asignaciones nuevas
se guardan en `logistica.contenedor_pedidos`; las cargas históricas se conservan.

- `GET /api/ofertas-publicas`: catálogo sin autenticación.
- `POST /api/ofertas-publicas/:id/comprar`: comprador autenticado, `cantidad_sacos` entera y `puerto_destino`.
- `GET /api/ofertas-publicas/compras`: compras propias del comprador o ventas de la empresa autenticada.

Verificar con `npm run test:ofertas-publicas` (revierte la transacción) y
`npm run test:logistica-concurrency` (elimina fixtures temporales al terminar).

## Asignación de preofertas a asistentes técnicos

Ejecutar `npm run db:migrate:preoferta-tecnico` (o `005_preoferta_tecnico.sql`)
sobre la base configurada en el backend y reiniciar
el servidor. Agrega la referencia persistente al AT y su índice sin modificar las
preofertas existentes. Las asignaciones anteriores enviaban únicamente un nombre que
no se guardaba: hay que asignarlas de nuevo. La empresa asigna mediante
`PATCH /api/preofertas/:id/asignar-tecnico` con `asistente_tecnico_id`; el backend
valida que la preoferta y el AT activo pertenezcan a la empresa de la sesión.
El panel del AT muestra las preofertas asignadas pendientes de inspección.

El contrato de creación y edición es `empresa_exportadora_id: UUID | null`.
Se presupone una empresa por caficultor y varios caficultores por empresa.
`null` conserva la opción "Sin asignar". Para varias empresas simultáneas por
productor haría falta una tabla intermedia en lugar de esta columna.

## Orden de preparación

1. Crear/restaurar la estructura base de conex5. El SQL adjunto no crea el resto
   de esquemas o tablas de la aplicación.
2. Ejecutar `001_caficultor_empresa.sql` conectado explícitamente a conex5.
   Ejemplo: `psql -h localhost -U TU_USUARIO -d conex5 -v ON_ERROR_STOP=1 -f migrations/001_caficultor_empresa.sql`
   desde la carpeta backend; también puede ejecutarse desde pgAdmin.
3. Cambiar `DB_NAME=conex5` en el entorno del backend y reiniciar el proceso.
4. Cargar la semilla con `npm run db:seed`. Su inserción de caficultores ahora
   utiliza el ID real de la empresa creada previamente.

La migración está preparada, no se ejecuta automáticamente al arrancar.
No se modificó `.env` ni se ejecutó la semilla durante este cambio.

## Por qué hacen falta estos cambios

- La FK impide guardar empresas inexistentes, incluso al escribir directamente
  en PostgreSQL. La validación del backend permite informar el error antes de
  crear una cuenta de usuario.
- `ON DELETE RESTRICT` evita borrar una empresa que todavía tiene productores;
  primero deben desvincularse o reasignarse explícitamente.
- `ON UPDATE CASCADE` mantiene la referencia si se modifica la PK de la empresa.
- El índice permite buscar productores por empresa sin recorrer toda la tabla.
- No se aplica `UNIQUE` a la FK: una empresa puede tener muchos productores.
- `observaciones_verificacion` deja de representar una empresa. No se convierten
  textos antiguos automáticamente porque los nombres pueden ser ambiguos.
- La creación de usuario y productor usa la misma transacción para evitar cuentas
  huérfanas cuando falla la creación del perfil.

La empresa vinculada al productor y `empresa_aliada_asignada_id` de una preoferta
son relaciones distintas: este cambio no reasigna ofertas existentes.

## Comprobación funcional después de preparar la base

Crear dos empresas, registrar un productor seleccionando una de ellas y comprobar:

```sql
SELECT c.id, c.nombres, c.empresa_exportadora_id, e.razon_social
FROM personas.caficultores c
LEFT JOIN personas.empresas_exportadoras e ON e.id = c.empresa_exportadora_id;
```

Recargar la pantalla, editar a la otra empresa y después seleccionar "Sin asignar".
Un UUID inexistente debe devolver 422; un fallo de guardado debe mantener abierto
el formulario y mostrar el error real. El catálogo recorre todas las páginas de
empresas y ya no agrega nombres ficticios.

Pruebas de servicio sin base: `node --test tests/caficultor-empresa.test.js`.
Estas pruebas no sustituyen la comprobación de la FK sobre conex5.

## Web Push

Ejecutar `npm run db:migrate:web-push` sobre la base configurada en `backend/.env`.
El script es idempotente y no depende de archivos SQL externos. Crea
`acceso.suscripciones_web_push` y `acceso.cola_web_push`, vinculadas a los usuarios
del sistema. Conserva las suscripciones existentes y admite varios dispositivos.

Configurar `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_EMAIL` (URI `mailto:` o
HTTPS), y reiniciar el backend. La pareja de claves se valida al cargar el servicio;
no es necesario regenerarlas si ya son válidas. El proceso del backend revisa la
cola cada 15 segundos. Los eventos se guardan en la misma transacción de la
operación y se envían después de confirmar. Los fallos de transporte no alteran
el flujo; se reintentan hasta 8 veces, se eliminan suscripciones 404/410 y los
avisos pendientes de más de un día se descartan. Las claves de evento evitan
duplicar las asignaciones de catadores y los avisos de resultados completos.

Eventos: asignación de AT al técnico, laboratorio al laboratorio, catación a los
catadores nuevos; inspección del AT y análisis físico a la empresa; hoja terminada al laboratorio;
resultados completos a empresa y caficultor; publicación al caficultor y a los
compradores activos suscritos. Los eventos sin dispositivos suscritos no generan
envíos retrospectivos. La cola conserva solo URLs internas y mensajes breves.

La campana del encabezado permite activar o desactivar los avisos. Se requiere
HTTPS o `localhost`, navegador compatible y permiso de notificaciones. El botón
«Probar aviso» aparece tras activarlas y usa `POST /api/web-push/test` con el
endpoint del navegador actual. Solo permite probar suscripciones de la sesión.
`GET /api/web-push/subscription` verifica que el dispositivo pertenece a esa cuenta.

Pruebas: `node --test tests/web-push.test.js`, y `npm run test:flujo-preoferta`
para el flujo real de PostgreSQL con datos revertidos y transporte simulado.

## Brokers vinculados a empresas

Ejecutar `003_broker_empresa.sql` en la base de datos del backend antes de usar el registro de brokers desde el rol empresa. La columna conserva el nombre `empresa_exportadora_is` del SQL entregado. El backend toma la empresa desde el usuario autenticado; el formulario no envía ese ID. Los brokers existentes quedan sin empresa (`NULL`) hasta que se asignen mediante una migración de datos comprobada. La lista del rol empresa muestra solo sus brokers; el administrador conserva la vista general.

## Inventario de precintos QR

### Tipos y muestras duales

Ejecutar `npm run db:migrate:tipos-precinto` desde `backend`. La migración JavaScript es idempotente; no requiere un archivo `.sql`. Los precintos anteriores conservan el tipo `SACO`. La empresa elige `SACO` o `MUESTRA` al generar cada lote, y el tipo se incluye en las etiquetas impresas.

La inspección requiere dos precintos distintos de tipo `MUESTRA`, bajo custodia del AT asignado: laboratorio (1 kg) y comercial (5 kg). El lector de cámara admite QR externos; también se puede pegar el enlace/token o el serial PX. La consulta previa solo valida disponibilidad: ambos se vinculan al guardar el acta, dentro de la misma transacción. No se pueden reutilizar ni sustituir después del registro. El inventario y el informe de empresa conservan preoferta, destino y serial. PostgreSQL impide usar un precinto de muestra como saco, incluso desde el CRUD genérico.

Verificar con `node --test tests/muestras-precinto.test.js` y `node scripts/verify-muestras-precinto.js` (PostgreSQL, datos revertidos). La cámara usa la dependencia `html5-qrcode` existente; necesita permiso del navegador y HTTPS o localhost.

La empresa crea de 1 a 500 precintos desde `/empresa/precintos`, imprime los QR externos por páginas de hasta 100 y entrega los seleccionados a un asistente técnico activo de su empresa. No indica un lote de café: `codigo_lote_fabricacion` es una referencia interna de generación obligatoria por el esquema y se asigna automáticamente. La oferta vinculada aparece vacía hasta que el técnico escanea el QR en `/tecnico/precintos` y lo vincula a un saco y una preoferta de la misma empresa. El backend asigna serial, token externo e interno, propietario y estado; el navegador no puede elegir estos valores. Los QR dañados se anulan con motivo y no se pueden reutilizar.

En producción hay que configurar `FRONTEND_URL` con la URL pública absoluta del frontend (por ejemplo, `https://conexcoffee.ejemplo.com`). Los QR nuevos abren `/trazabilidad/:token`; la impresión desde la página de empresa usa el origen actual del frontend también para precintos creados antes de este cambio. Los QR antiguos que apuntan al endpoint JSON redirigen a la página nueva cuando se abren en un navegador. Un visitante sin sesión que escanea un precinto todavía sin saco vuelve a la página principal. Cuando ya está vinculado, la ficha pública muestra datos de café, origen, precio esperado y nombre/correo del productor; el AT y el laboratorio reciben acciones adicionales, comprobadas por el backend. El código de preoferta identifica la oferta comercial; el esquema actual no enlaza directamente una preoferta con un lote de cultivo concreto, por lo que no se muestra un nombre de lote que podría ser incorrecto. Para escanear con cámara se requiere un navegador compatible con `BarcodeDetector` y HTTPS o localhost. Siempre queda disponible el ingreso manual o con lector externo. La tabla `logistica.inventario_precintos_qr` y `logistica.sacos_cafe` deben existir en la base de datos.
