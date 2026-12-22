# Visualización de fincas: Colombia en Mapas / IGAC

La vista compartida `FincaMapa` muestra el **Mapa Híbrido Colombia**, el mismo
mapa base ofrecido por Colombia en Mapas. Las rutas se abren por separado en
Google Maps; no se usa una API de rutas de pago.

## Servicio seleccionado

- Portal: https://www.colombiaenmapas.gov.co/
- Guía oficial de mapas base: https://www.colombiaenmapas.gov.co/colombia-mapas/como-interactuar-con-los-mapas-base/index.html
- Servicio: https://tiles.arcgis.com/tiles/RVvWzU3lgJISqdke/arcgis/rest/services/Mapa_Hibrido/MapServer
- Elemento público del IGAC: https://www.arcgis.com/home/item.html?id=f2392f12add642f3b7081870cdd70ea8
- Atribución publicada por el servicio: **IGAC**. Se muestra junto al mapa.

Se verificó el acceso público sin token ni clave y una tesela JPEG real de la
zona de Popayán (`tile/12/2020/1176`, HTTP 200). No se configura una cuenta,
suscripción ni facturación de ArcGIS o Google para esta visualización.

El marco de datos abiertos del IGAC contempla uso libre y gratuito con
atribución: https://www.igac.gov.co/sites/default/files/transparencia/normograma/resolucion_616_de_2020.pdf
El campo `licenseInfo` del elemento de ArcGIS no declara una licencia específica;
no se presenta ese campo vacío como una licencia independiente. Se conserva el
crédito del servicio y el enlace al portal oficial. El acceso público no implica
garantía de disponibilidad ni un compromiso de precios futuro.

La cartografía vectorial `carto100000colombia2019` también fue probada: respondió
al exportar pero produjo una imagen vacía en Popayán; por eso no se utiliza.

## Comportamiento

- Vista centrada en la ubicación guardada, con controles de acercar/alejar.
- Teselas Web Mercator de 256 px, niveles 3 a 15. No representa límites prediales.
- Solo solicita las teselas visibles; no descarga paquetes ni precarga zonas.
- Espera 450 ms antes de cargar para evitar solicitudes por cada tecla del formulario.
- Las imágenes se solicitan directamente al servicio público, con el caché normal
  del navegador. No se envían cookies de sesión del backend al IGAC.
- Ante errores del proveedor, muestra un aviso y permite reintentar; los enlaces
  de Google Maps permanecen disponibles.
- No se añaden bibliotecas, claves o infraestructura de mapas.

## Mapa general de fincas

`MapaFincas` muestra los registros recibidos del Context de cada rol:

- Superadmin: todas las fincas en `/superadmin/fincas`.
- Empresa: sus fincas vinculadas en `/empresa/caficultores`.
- Productor: sus fincas en `/caficultor/fincas`.

El backend conserva sus filtros de pertenencia. No se publica un listado global
anónimo. Superadmin y productor recorren todas las páginas de `/fincas`; la
empresa ya tenía esta carga completa.

El filtro usa el departamento registrado y ajusta el encuadre a los puntos
visibles. No dibuja fronteras departamentales. Las fincas sin coordenadas válidas
se cuentan como pendientes; no se les asignan coordenadas ficticias. Se puede
seleccionar un punto o una finca de la lista y abrir su ruta en Google Maps.
Los límites prediales y polígonos editables requieren una ampliación posterior.

## Costos y condiciones

Mostrar más puntos sobre las mismas teselas no activa un pago en la aplicación.
No hay claves facturables, cuentas de pago, suscripciones ni umbrales automáticos
de cobro configurados para este servicio. Sí puede variar el consumo normal de
red y alojamiento del sistema. No se conoce una cuota pública de fincas que
obligue a pagar.

Si el proveedor cambia sus condiciones, exige autenticación o deja de prestar
el servicio, se debe revisar antes de contratar una alternativa. Un error HTTP
no es evidencia de cobros. Las suscripciones de otro proveedor, servicios de
rutas de pago o alojamiento propio requerirían una decisión aparte.
