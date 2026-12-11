# Imágenes del backend

Las nuevas imágenes se guardan en `uploads/imagenes/`, en la raíz del repositorio,
fuera de `backend`. La carpeta está excluida de Git y se crea automáticamente.
Debe incluirse en los respaldos del servidor y mantenerse entre despliegues.
No hace falta migrar la base de datos: se conservan los campos URL existentes.

El servicio común `services/ImageStorageService.js` convierte JPG, PNG, WebP y AVIF
estáticos a WebP, calidad 80, máximo 1920 × 1920 sin agrandar imágenes pequeñas.
Aplica la orientación de la cámara, conserva transparencia y elimina metadatos EXIF.
La compresión reduce el peso habitualmente; un archivo ya optimizado puede no reducirse.
Límites: 5 MB y 32 megapíxeles por imagen; 8 imágenes y 20 MB de entrada por registro.

## Subir un archivo

`POST /api/imagenes` requiere sesión. Acepta:

- `multipart/form-data`: archivo en `imagen`, y `tipo` opcional (`general`, `fincas`,
  `inspecciones` o `blog`). Máximo un archivo por solicitud.
- JSON: `{ "imagen": "data:image/png;base64,...", "tipo": "fincas" }`.

Devuelve `data.url`, `filename`, `width`, `height`, `bytes`, `original_bytes` y `format`.
Guardar `data.url` en el campo de imagen del registro correspondiente. La ruta de disco
no se devuelve al cliente. `GET /api/imagenes/<archivo>.webp` sirve la imagen pública.
El proxy de Vite ya reenvía `/api`; en producción debe reenviarse también esa ruta al backend.

## Guardado directo en las clases existentes

`BaseRepository.create/update` procesa automáticamente los campos declarados por el modelo:

- `Finca.foto_portada_url` (también se traduce el alias `logoUrl`).
- `PublicacionBlog.imagen_destacada_url`.
- `InspeccionFinca.fotos_evidencia`: arreglo de URLs o de objetos `{ tipo, nombre, url }`.

Si un campo contiene un data URL de imagen, se comprime y se reemplaza por la URL
del archivo antes de persistir. Las URLs HTTP(S) y rutas públicas existentes se conservan;
no se descargan imágenes externas. Se rechazan referencias `blob:` del navegador.
No se eliminan imágenes antiguas al reemplazarlas, para conservar referencias históricas.
Si falla la conversión de un lote o la escritura inmediata del registro, se eliminan
los archivos nuevos de esa operación. Una subida independiente conserva su archivo
aunque después el cliente decida no utilizarlo.

Para otra clase con imágenes, declarar uno de los campos estándar en el modelo o ampliar
el mapa `policies` del servicio; las clases que usan `BaseRepository` compartirán el proceso.
Los flujos que escriban por SQL directo o `Model.update` deben invocar el servicio explícitamente.
Los QR SVG generados por el sistema y documentos PDF no son cargas de fotografías.

Verificación: `node --test tests/image-storage.test.js` desde `backend`.

## Ofertas públicas de productores externos

`POST /api/ofertas-productores-externos` exige `imagenes_almacenamiento` con exactamente
3 data URLs de imágenes distintas (máximo 5 MB cada una), además del formulario y captcha
cuando corresponda. No exige cuenta de usuario: la validación de captcha y el limitador
de la ruta pública se conservan. Se convierten a WebP mediante el mismo servicio y se
guardan con prefijo `ofertas-`. La oferta conserva un arreglo de URLs en JSONB; no se
guardan imágenes base64 en PostgreSQL. Si falla el guardado o el correo, se limpian los
archivos nuevos. Las fotos aparecen en la revisión de ofertas externas de Empresa.

Preparar la columna con `npm run db:migrate:imagenes-ofertas-externas`, desde `backend`,
y reiniciar el servidor. La migración JavaScript no necesita `.sql` y deja las ofertas
históricas con arreglo vacío; la exigencia de tres imágenes aplica a solicitudes nuevas.

## Recuperar un correo de confirmación

`POST /api/ofertas-productores-externos/reenviar-confirmacion` recibe `correo_electronico`
y captcha en producción. La opción está disponible en `/agregar-producto` y en la
pantalla de confirmación, incluso si el enlace está incompleto o vencido.
Renueva únicamente la solicitud pendiente más reciente del correo, sin cambiar datos
ni fotos, y deja sin validez su enlace anterior. El nuevo enlace dura 24 horas.
No reactiva ofertas publicadas ni solicitudes de productores que ya tienen cuenta o vínculo.
Existe una espera mínima de un minuto por oferta y un límite de cinco intentos por IP
cada quince minutos. La respuesta pública no revela si el correo está registrado.
Si falla el envío, la transacción conserva el enlace anterior. No requiere migración.
En desarrollo, el enlace de un correo simulado aparece en la consola del backend;
`confirmacion_hash` en PostgreSQL sigue siendo solo el hash y no sirve para confirmar.
