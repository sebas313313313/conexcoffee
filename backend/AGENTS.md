# Entrada de datos

- En toda operación HTTP de escritura, definir o actualizar el contrato de campos permitidos en `middleware/requestContracts.js`, incluidas las rutas alternativas.
- Desestructurar o seleccionar explícitamente los campos de entrada antes de usarlos. No pasar ni expandir `req.body` directamente a modelos, repositorios o consultas. `requestInput` aplica los DTO de los endpoints actuales antes de los controladores.
- Separar campos editables de campos internos: IDs generados, hashes, saldos, auditoría y estados calculados se producen en el servidor. Los cambios de estado y asignaciones se hacen por sus operaciones autorizadas.
- Validar tipos, límites, permisos y pertenencia en el servicio. La selección de campos no reemplaza esas comprobaciones.
- Usar parámetros enlazados/replacements en SQL; nunca interpolar datos del cliente ni ejecutar texto recibido. Validar también claves anidadas y conservar la verificación de firmas de integraciones.
- Al agregar un endpoint, probar campos inesperados y preservar los valores válidos `false`, `0` y `null` según el dominio.
