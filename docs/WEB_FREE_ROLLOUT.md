# Acceso web gratuito sin vencimiento

El servicio canónico de IMMIGRA.site controla este modo con IMMIGRA_OPEN_WEB_FREE=true. No hay fecha de finalización ni tarea de reactivación. Mantener el modo activo hasta que el propietario solicite otro cambio.

- Ciudadanía, asilo y residencia mantienen el estudio local sin límite ni tarjeta. Para practicar con IA de forma recurrente se necesita una cuenta verificada. También sirven las cuentas con una prueba vencida.
- IMMIGRA_WEB_FREE_ACTIONS_PER_DAY permite ajustar el máximo por cuenta (20 por defecto). IMMIGRA_WEB_FREE_GLOBAL_ACTIONS_PER_DAY fija el tope conjunto del servicio (200 por defecto). Los topes se reinician a medianoche UTC. Las demostraciones conservan sus límites y cuentan para el total. El número de acciones no fija un importe en dólares.
- Se usan los contadores distribuidos existentes, con una clave por fecha y ámbito. El intento consume primero el contador de cuenta, luego el global. Un usuario que agotó su cupo no consume más cupo general. Un intento denegado por el tope general puede contar en el cupo de la cuenta de ese mismo día. Ante un error del contador se detiene la llamada al proveedor.
- Las sesiones web gratuitas se registran con la categoría existente free_allowance y la clave única de sesión. No se necesita migrar la base de datos. No se cambian fechas de prueba, derechos de pago, cuentas ni compras nativas.
- No se crean compras web nuevas en modo gratuito. Se conservan la gestión de suscripciones y la conciliación de compras previas. Una sesión de pago abierta antes puede seguir siendo pagable en Stripe. Las suscripciones anteriores conservan su configuración de renovación. No cancelar ni reembolsar sin instrucción separada.

## Comprobaciones

1. Ejecutar npm run build. Las pruebas de integración usan una base aislada, cuentas ficticias y proveedores simulados. Cubren el caso de prueba vencida, el uso de una suscripción, la apertura de sesión repetida, el máximo diario, las compras bloqueadas y el acceso nativo.
2. Verificar en el servicio publicado que /api/account/public-config devuelve webFreeAccess.dailyActions, trialPolicy.days nulo y billing.enabled falso. Revisar /api/billing/status, la página de cuenta y las guías en español e inglés.
3. Si se solicita cambiar de modo, mantener IMMIGRA_PAUSE_NEW_WEB_CHECKOUT=true antes de desactivar IMMIGRA_OPEN_WEB_FREE para conservar la pausa de compras. No se modifican ni se reinician los plazos históricos. Revisar el anuncio de la transición y los pagos anteriores antes de reabrir compras.
