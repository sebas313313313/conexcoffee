# ☕ ConexCoffee – Backend API

API REST transaccional y de trazabilidad inmutable para comercio exterior de café especial colombiano (SCA >= 80). Construida bajo arquitectura orientada a objetos (POO), multiesquema en PostgreSQL, estándares de diseño REST uniformes y catálogo institucional de errores (`CC-XXXX`).

---

## 🏛️ 1. Arquitectura y Estructura POO por Módulos

El proyecto está organizado de manera modular en la carpeta [`modules/`](file:///c:/Users/Usuario/Documents/conexCofee/backend/modules). Cada módulo representa una entidad/tabla de la base de datos y contiene una estructura de 4 capas:

```
modules/
├── baseRepository.js       # Repositorio genérico con paginación y metadatos
├── baseService.js          # Servicio genérico con validaciones y DomainError
├── baseController.js       # Controlador genérico con formato REST uniforme
├── index.js                # Registro y asociaciones entre modelos Sequelize
│
├── [nombre_tabla]/
│   ├── [NombreTabla].js    # Modelo Sequelize con mapeo al esquema PostgreSQL
│   ├── repository/         # Operaciones de persistencia y consultas SQL avanzadas
│   ├── services/           # Lógica de negocio, reglas de dominio y errores CC-XXXX
│   ├── controller/         # Orquestación HTTP, deserialización y respuestas uniformes
│   └── router/             # Definición de endpoints REST y middlewares
```

### Módulos Implementados

| Módulo | Esquema DB | Tabla | Descripción |
| :--- | :--- | :--- | :--- |
| **`catalogo_errores`** | `auditoria` | `catalogo_errores` | Consulta y gestión del catálogo institucional de errores CC-XXXX. |
| **`usuarios_sistema`** | `acceso` | `usuarios_sistema` | Autenticación JWT, registro, login, roles y seguridad perimetral. |
| **`caficultores`** | `personas` | `caficultores` | Perfil de productores, verificación documental y billetera COP. |
| **`fincas`** | `agronomia` | `fincas` | Fincas georreferenciadas, perfil agroecológico y altitud. |
| **`variedades_cafe`** | `agronomia` | `variedades_cafe` | Catálogo botánico (Castillo, Geisha, Borbón Rosado, etc.). |
| **`lotes_cultivo`** | `agronomia` | `lotes_cultivo` | Lotes de cultivo por finca, variedad y tipo de sombra. |
| **`preofertas`** | `cosechas` | `preofertas` | Preofertas de café, modalidades directa/bolsa libre y conversión kg/cargas. |
| **`inspecciones_finca`** | `cosechas` | `inspecciones_finca` | Inspección técnica offline/online con control de humedad (10%-12%). |
| **`evaluaciones_fisicas`**| `calidad` | `evaluaciones_fisicas` | Análisis físico de laboratorio (humedad, densidad, aw, factor rendimiento). |
| **`evaluaciones_sensoriales_cva`** | `calidad` | `evaluaciones_sensoriales_cva` | Catación SCA bajo protocolo CVA (8 fases) y exportación JSON compilada. |
| **`inventario_precintos_qr`** | `logistica` | `inventario_precintos_qr` | Control de precintos preexistentes con doble token (QR interno/externo). |
| **`sacos_cafe`** | `logistica` | `sacos_cafe` | Custodia individual por saco, sellado y quema de QR interno en destino. |
| **`trazabilidad_escaneos`** | `logistica` | `trazabilidad_escaneos` | Vistas públicas (consumidor) y técnicas (actores autenticados) con GPS e IP. |
| **`contenedores_virtuales`**| `logistica` | `contenedores_virtuales` | Contenedores marítimos y control de zarpe blindado al 100% de pago. |
| **`pedidos_internacionales`**| `finanzas` | `pedidos_internacionales` | Pedidos en USD con esquema de pagos 30% anticipo / 70% saldo. |
| **`alertas_seguridad`** | `auditoria` | `alertas_seguridad` | Bitácora inmutable de alertas de fraude e integridad perimetral. |

---

## 📡 2. Estándares de Diseño REST

### Formato Uniforme de Respuesta Exitosa (HTTP 200 / 201)
```json
{
  "status": "success",
  "data": { ... },
  "meta": {
    "page": 1,
    "limit": 20,
    "totalRecords": 100,
    "totalPages": 5
  },
  "error": null
}
```

### Estructura Uniforme de Errores y Códigos de Dominio (`CC-XXXX`)
```json
{
  "status": "error",
  "data": null,
  "meta": null,
  "error": {
    "code": "CC-0E15",
    "message": "El código QR escaneado ya se encuentra vinculado a otro lote.",
    "details": "Lote ID #104 verificado en Finca La Esperanza."
  }
}
```

---

## 🛡️ 3. Catálogo Institucional de Errores (`CC-XXXX`)

| Código | Categoría | Descripción | HTTP |
| :--- | :--- | :--- | :--- |
| **`CC-0000`** | `SISTEMA` | Error interno no controlado del servidor | 500 |
| **`CC-0001`** | `AUTENTICACION` | Credenciales inválidas o cuenta inactiva | 401 |
| **`CC-0002`** | `AUTENTICACION` | Token de autenticación ausente o formato inválido | 401 |
| **`CC-0003`** | `AUTENTICACION` | Sesión expirada o revocada | 401 |
| **`CC-0004`** | `SISTEMA` | Recurso no encontrado (404) | 404 |
| **`CC-0005`** | `VALIDACION` | Error de validación de campos / esquema | 422 |
| **`CC-0006`** | `CONFLICTO` | Registro duplicado o clave única ya existente | 409 |
| **`CC-0007`** | `SEGURIDAD` | Límite de tasa excedido temporalmente (Rate Limit) | 429 |
| **`CC-0008`** | `SEGURIDAD` | Origen no permitido por la política CORS | 403 |
| **`CC-0A10`** | `PERMISOS` | El rol actual no tiene autorización para esta acción | 403 |
| **`CC-0E15`** | `SEGURIDAD_QR` | Intento de registro o escaneo de código QR duplicado o ya canjeado | 400 |
| **`CC-0E16`** | `SEGURIDAD_QR` | Apertura de QR interno fuera de destino (Posible fraude en tránsito) | 403 |
| **`CC-0C20`** | `CALIDAD_SCA` | El puntaje total SCA es inferior al mínimo requerido de 80.00 puntos | 422 |
| **`CC-0C21`** | `CALIDAD_FISICA` | Humedad en pergamino seco fuera de rango permitido (10% - 12%) | 422 |
| **`CC-0E24`** | `CALIDAD_TRILLA` | Defecto crítico (sobrehumedad > 12.5% o fenol) en Evaluación 2 | 422 |
| **`CC-0F30`** | `PAGOS` | Intento de autorizar zarpe marítimo sin liquidación del saldo 70%-75% | 400 |
| **`CC-0L40`** | `LOGISTICA` | Capacidad máxima del contenedor virtual excedida | 400 |

---

## 🔒 4. Seguridad Perimetral

1. **Desinfección de Cabeceras (`helmet`):** Protección contra clickjacking, MIME sniffing y vulnerabilidades XSS.
2. **Validación CORS Restrictiva:** Restricción estricta de orígenes autorizados leídos dinámicamente desde el entorno (`allowedOrigins`).
3. **Rate Limiting Multicapa (`express-rate-limit`):**
   - **General:** 100 peticiones cada 15 minutos en toda la API.
   - **Sensible:** 20 peticiones cada 15 minutos en autenticación (`/login`, `/register`), quema de códigos QR (`/canjear-qr-interno`), pedidos y autorización de zarpe.
4. **Protección DDoS y SQL Injection:** Middlewares [`ddosShield.js`](file:///c:/Users/Usuario/Documents/conexCofee/backend/middleware/ddosShield.js) y [`sqlShield.js`](file:///c:/Users/Usuario/Documents/conexCofee/backend/middleware/sqlShield.js).

---

## 🚀 5. Puesta en Marcha

### Prerrequisitos
- Node.js 18+ (Recomendado v20+)
- PostgreSQL 14+ con la base de datos `conex3` (o `conexcoffee`) restaurada.

### Configuración `.env`
```env
PORT=3001
NODE_ENV=development
DB_HOST=localhost
DB_PORT=5432
DB_NAME=conex3
DB_USER=postgres
DB_PASSWORD=tu_password
JWT_SECRET=tu_jwt_secret
```

### Ejecución
```bash
# Modo desarrollo con nodemon
npm run dev

# Ejecutar tests de integración automatizados
node scripts/test-api.js
```
## Ofertas de productores sin cuenta

En `backend`, ejecuta `npm run db:migrate:ofertas-externas` sobre la base configurada antes de usar el formulario `/agregar-producto` y el listado `/empresa/ofertas-libres`. La migración agrega `personas.productores_externos` y `cosechas.ofertas_productores_externos`.

Para el formulario vigente aplica también `npm run db:migrate:imagenes-ofertas-externas` y `npm run db:migrate:datos-preoferta`. Esta última agrega `precio_carga_cop`, `descripcion_proceso` y la tabla de adjuntos de análisis. Son migraciones repetibles que conservan los registros existentes. Si PostgreSQL devuelve `42703` al crear una oferta, revisa que estas migraciones estén aplicadas en la base configurada para ese backend.

Los enlaces de confirmación y de invitación se envían por SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`) o Resend (`RESEND`). Configura `EMAIL_FROM` y `FRONTEND_URL` con el remitente y el origen real del frontend. Se mantienen la confirmación por correo y los límites de solicitudes de las rutas públicas.

El productor dispone de 24 horas para confirmar su publicación. Las ofertas confirmadas duran 15 días. Una empresa puede reservar al productor mediante una invitación de hasta tres días, limitada por la vigencia de la oferta. Al aceptar, se crean la cuenta y el perfil dentro de la misma transacción. Las demás ofertas de ese productor quedan registradas y salen del listado para nuevas vinculaciones. El backend revisa cada diez minutos las ofertas vencidas para avisar por correo.

## Demostración con Dev Tunnels

1. Reenvía el puerto `5173` en Dev Tunnels. En `frontend/.env`, configura `DEV_TUNNEL_HOST` con el hostname exacto de ese túnel, sin `https://`, ; en desarrollo el frontend usa `/api` automáticamente.
2. En `backend/.env`, añade la URL HTTPS completa del túnel a `EXTRA_ALLOWED_ORIGINS`, separada por comas si ya hay otros orígenes. Para enviar enlaces que funcionen fuera de tu máquina, configura `FRONTEND_URL` con esa misma URL pública.
3. Inicia el backend con `npm run dev` desde `backend`. En `frontend`, detén el servidor de desarrollo si ya usa el `5173` y ejecuta `npm run dev` para trabajar con el backend local a través del proxy.
4. Abre `/api/health` desde el dominio del frontend para comprobar que Vite reenvía las peticiones al backend. `npm run demo` sirve una compilación de producción y por tanto apunta a `https://api.conexcoffee.co/api`.

También puedes ejecutar `npm run dev` en el frontend para trabajar con recarga automática.
Ambos comandos aceptan únicamente los hosts indicados en `DEV_TUNNEL_HOST` (separados por
comas si hay varios). Si VS Code cambia la dirección del túnel, actualiza esa variable y
el origen exacto en `EXTRA_ALLOWED_ORIGINS`, y reinicia ambos servidores.
El navegador usa `/api` en el mismo dominio del frontend, por lo que la sesión no depende
de cookies entre dos túneles diferentes. No hace falta reenviar el puerto `3001`.
Con `NODE_ENV=development`, los limitadores generales, de operaciones sensibles y de
ráfagas no bloquean las pruebas. En producción siguen aplicando sus límites.

El proxy usa `http://127.0.0.1:3001` por defecto. Si el backend escucha en otro puerto, ajusta `API_PROXY_TARGET` en `frontend/.env`. Comparte el túnel de Vite y mantén PostgreSQL (`5432`) en local. La compilación de producción tiene fijada la API `https://api.conexcoffee.co/api`, sin depender de variables de Vercel.

## Reuniones de catación

El laboratorio crea una reunión desde `/laboratorio/analisis-sensorial`, selecciona los análisis físicos vigentes de sus preofertas asignadas y un panel común de catadores. Cada muestra corresponde a una preoferta distinta y se evalúa como un grupo de cinco tazas. Cada catador envía una hoja por muestra; una hoja enviada es inmutable. El SCA y el perfil sensorial se consolidan por muestra cuando termina todo el panel, y alimentan la decisión de la empresa y la trazabilidad pública.

- `POST /api/sesiones-catacion`: `titulo, objetivo, fecha_sesion, muestras (IDs de análisis físicos), catador_ids`. Empresa, laboratorio y autor se resuelven desde la cuenta autenticada.
- `GET /api/sesiones-catacion/muestras-disponibles`: muestras elegibles del laboratorio.
- `POST /api/sesiones-catacion/:id/muestras/:muestraId/resultado`: envío único del catador asignado con `puntuacion_catador, conclusion_catador, detalle_evaluacion`. El detalle versión 3 contiene una muestra de cinco tazas.
- Las consultas de reuniones y hojas respetan los permisos del laboratorio, empresa, catador y productor. Las hojas no se crean ni editan mediante CRUD genérico.

Migración: `npm run db:migrate:reuniones-catacion`. En la primera ejecución elimina las cataciones del modelo anterior y sus asignaciones; conserva análisis físicos, inspecciones y fotografías. Las ofertas publicadas que dependían de esas cataciones vuelven a evaluación para recibir resultados nuevos. La migración se puede repetir sin borrar reuniones del modelo nuevo. No se requieren archivos SQL manuales.

Verificación: `npm run test:reuniones-catacion` comprueba dos preofertas con panel común, resultados independientes, envío único, permisos y SCA público. `npm run test:flujo-preoferta` verifica el flujo hasta publicación. Ambas pruebas revierten sus datos.

## Backend Docker con PostgreSQL en otro contenedor

El Compose del backend se conecta a `postgres_db:5432`, base `conexcoffe`, usuario `postgres`, mediante la red externa `conexcoffee-net`. En `backend/.env`, `DB_PASSWORD` debe coincidir con la contraseña `POSTGRES_PASSWORD` usada por PostgreSQL. Mantén también las demás variables de producción de la aplicación (sesión, dominios, correo y servicios configurados).

Crea la red una sola vez en el VPS con `docker network create conexcoffee-net`. En el Compose separado de PostgreSQL, añade `networks: [conexcoffee]` dentro del servicio `db` y estas declaraciones al nivel de `services`:

```yaml
volumes:
  pgdata:

networks:
  conexcoffee:
    name: conexcoffee-net
    external: true
```

Si ya existe el bloque `volumes`, conserva la definición y el nombre de volumen que esté usando PostgreSQL. Mantén su publicación `127.0.0.1:5432:5432`: el backend se conecta por la red de Docker y no necesita exponer la base a Internet. Vuelve a aplicar ese Compose para que el contenedor se incorpore a la red. Si PostgreSQL ya está levantado, también puedes conectarlo sin recrearlo con `docker network connect conexcoffee-net postgres_db`; conserva igualmente la red en su Compose para futuras recreaciones.

El backend escucha siempre en el puerto interno `3000`. La variable `PORT` del `.env` determina únicamente el puerto publicado en el VPS (`3000` si no está definida). Las imágenes persisten en `../uploads/imagenes`, fuera del contenedor; copia allí las imágenes existentes al trasladar la aplicación.

Tras comprobar que PostgreSQL está listo y que la base contiene el esquema y los datos de ConexCoffee, ejecuta desde `backend`:

```bash
docker compose config --quiet
docker compose up -d --build
docker compose logs --tail=100 app
```

La imagen `postgres:16-alpine` crea una base vacía la primera vez: el backend no restaura automáticamente el esquema completo. Conserva el volumen de PostgreSQL al actualizar los contenedores. Este Compose levanta únicamente el backend; el frontend y su proxy se despliegan por separado.

## API pública con HTTPS (Nginx instalado en el VPS)

La plantilla `deploy/nginx-api.conf` envía las solicitudes al puerto local del backend, conserva el prefijo `/api`, transmite el protocolo y la IP al backend y admite cuerpos de hasta 32 MB para las imágenes. Reemplaza `api.tudominio.com` por el dominio real. Si `PORT` no es `3000`, ajusta el puerto de `proxy_pass`. El Compose publica el backend solo en `127.0.0.1`: el acceso público pasa por Nginx.

En el DNS del dominio, crea un registro A para `api` con la IP pública del VPS. Permite tráfico entrante a los puertos 80 y 443 en el firewall del VPS y del proveedor. Espera a que el DNS resuelva hacia esa IP antes de pedir el certificado.

En Ubuntu/Debian, desde la carpeta `backend`, instala Nginx y Certbot si no están instalados:

```bash
sudo apt update
sudo apt install -y nginx certbot python3-certbot-nginx
sudo cp deploy/nginx-api.conf /etc/nginx/sites-available/conexcoffee-api
sudo nano /etc/nginx/sites-available/conexcoffee-api
sudo ln -s /etc/nginx/sites-available/conexcoffee-api /etc/nginx/sites-enabled/conexcoffee-api
sudo nginx -t
sudo systemctl reload nginx
```

Con el dominio real ya configurado en el archivo, ejecuta (sustituye el dominio de ejemplo):

```bash
sudo certbot --nginx -d api.tudominio.com --redirect
sudo certbot renew --dry-run
docker compose up -d --build
curl https://api.tudominio.com/api/health
```

`nginx -t` debe pasar antes de recargar. Si el enlace de `sites-enabled` ya existe, no lo vuelvas a crear. Comprueba el temporizador de renovación con `systemctl list-timers --all | grep certbot`; si no aparece, revisa la tarea de renovación instalada por el paquete.

En el `.env` del backend, `FRONTEND_URL` es el origen HTTPS de la web (sin `/api`), y `EXTRA_ALLOWED_ORIGINS` permite otros orígenes exactos de la web si los necesitas. El frontend de producción apunta directamente a `https://api.conexcoffee.co/api`. Mantén web y API bajo el mismo dominio base para conservar el funcionamiento de las cookies `SameSite=Lax`; si usas dominios base diferentes, se necesita revisar la política de cookies. El certificado público lo gestiona Nginx; no se instala dentro de Node ni de PostgreSQL.

### Frontend de Vercel

El origen `https://conexcoffee-alpha.vercel.app` está autorizado explícitamente por CORS, con credenciales. No se autoriza todo `*.vercel.app`. Si esa es la web activa y la API está en otro dominio base, configura en el `.env` del backend:

```env
FRONTEND_URL=https://conexcoffee-alpha.vercel.app
COOKIE_SAME_SITE=none
```

`COOKIE_SAME_SITE=none` mantiene `HttpOnly` y exige `Secure`, tanto al crear como al borrar la cookie. Requiere HTTPS. Sin esa variable, se conserva `lax`. Recrea el backend después de subir estos cambios: `docker compose up -d --build`. En Vercel debes desplegar una nueva compilación del frontend para aplicar el destino fijo `https://api.conexcoffee.co/api`; no depende de variables de API del panel.

Las políticas del navegador pueden bloquear cookies de terceros incluso con CORS y `SameSite=None` correctos. Para evitar depender de ellas, usa un dominio propio en Vercel que comparta el dominio base con la API o un proxy del mismo origen.

## Compatibilidad temporal con el frontend anterior de diseño

El backend conserva los contratos anteriores de fincas, lotes y QR mientras se
actualizan las pantallas. Los campos nuevos opcionales pueden omitirse. Al
arrancar se preparan sus columnas sin borrar registros ni anular códigos QR.
Consulta [la guía de despliegue y configuración](docs/compatibilidad-frontend.md)
antes de publicarlo en el servidor.
