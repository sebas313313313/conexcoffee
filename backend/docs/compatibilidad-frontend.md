# Desplegar el backend con el frontend anterior de diseño

La referencia de compatibilidad es el frontend anterior a los cambios de esta
conversación (contratos de fincas, lotes y precintos de `fe65bdb`). No es una
garantía para cualquier versión histórica o para cuerpos sin datos esenciales.

## Qué se conserva

- Fincas: acepta `areaCafe`, `areaOtrosCultivos` y `areaConservacion`, y obtiene
  el área total sumando esos componentes si no se envía un total explícito.
  El formulario nuevo puede seguir enviando directamente `area_total_hectareas`.
- No exige PDF, galería, historia ni coordenadas para registrar una finca.
  Las coordenadas vacías se guardan como `NULL`; valores inválidos se rechazan.
- Lotes: manejo, secado, edad y árboles son opcionales. Los campos nuevos vacíos
  se guardan como `NULL` y se conserva un número de árboles igual a cero.
- QR: se conservan temporalmente `POST /inventario-precintos-qr/lotes`,
  `/entregas` y `/vincular-saco`. Mantienen la autorización y custodia originales.
  El formulario anterior puede validar muestras en custodia y vincularlas al
  guardar la inspección. El flujo nuevo `/preparar-preoferta` sigue disponible.
- No se omiten permisos, pertenencia, límites de pesos, dictámenes, fotos o
  muestras necesarias para completar una inspección y avanzar su flujo.
  No se devuelve éxito si la operación no se guardó.

## Preparación de la base del servidor

Al iniciar con `node index.js` o Docker se preparan los campos opcionales nuevos
de fincas, lotes, preofertas e inspecciones, los adjuntos de análisis y los tipos
de muestra QR. Solo se agregan columnas/tablas conocidas y se adapta la
restricción necesaria para muestras vinculadas antes de la inspección. No se
usa sincronización automática destructiva, ni se eliminan registros o QR.

Se necesita permiso de PostgreSQL para estas migraciones. La base debe tener
las tablas centrales del proyecto; esto no instala una base vacía. Si falta un
permiso o el esquema es incompatible, el arranque falla explícitamente para no
publicar una API que falle silenciosamente al guardar.

También se puede preparar explícitamente antes del despliegue:

```powershell
cd backend
npm run db:migrate:compat
```

En el servidor con el contenedor que usa este proyecto:

```sh
docker exec conexcoffee-backend npm run db:migrate:compat
```

Ejecutarlo en la computadora de desarrollo solo actualiza la base local: hay
que ejecutarlo con el entorno del servidor que recibe las peticiones. El comando
muestra el host y el nombre de la base donde se ejecutó, sin credenciales.

## Configuración temporal

```env
# Valores por defecto; mantener mientras diseño use el frontend anterior.
AUTO_MIGRATE_COMPAT=true
LEGACY_QR_ENABLED=true
```

Después de preparar el esquema con un usuario de migraciones, se puede definir
`AUTO_MIGRATE_COMPAT=false` si la cuenta de ejecución no debe modificar esquemas.
Cuando todos usen el frontend nuevo, `LEGACY_QR_ENABLED=false` retira las rutas
antiguas de escritura y el listado de precintos antiguos. No borra sus registros.

**No ejecutar `db:migrate:qr-preoferta` para este despliegue de compatibilidad:**
es la migración de reinicio solicitada antes para desarrollo y anula QR anteriores.
La preparación automática y `db:migrate:compat` no ejecutan ese reinicio.

El frontend anterior de diseño conservará sus pantallas actuales; las pantallas
nuevas (mapa general, preparación de QR y compartir por WhatsApp) requieren
publicar el frontend nuevo cuando se quiera mostrarlas.
