# Acceso web gratuito sin vencimiento

- Estudio local en los módulos de ciudadanía, asilo y residencia: sin tarjeta, sin cuenta obligatoria y sin límite de uso.
- En IMMIGRA.site, las personas con cuenta verificada pueden usar IA sin caducidad del acceso, incluso si su prueba anterior ya terminó.
- No es IA ilimitada. El punto de partida es 20 acciones de IA por cuenta verificada al día y 200 acciones gratuitas diarias para toda la web. Los intentos admitidos cuentan para la cuota; una conversación por voz también conserva sus límites técnicos. El día se reinicia a las 00:00 UTC. El servicio conserva los límites de protección existentes. Los usos de demostración conservan su propio cupo, además del máximo del servicio.
- Las acciones gratuitas quedan registradas solo mediante identificadores técnicos; la cuota no registra respuestas, audios, texto de documentos, direcciones de correo ni casos.
- No se crean nuevos pagos web cuando está activo el modo gratuito. No se cancelan suscripciones, no se cambian renovaciones, no se emiten reembolsos y no se tocan compras de iOS/Android. El portal de gestión y la conciliación de pagos anteriores siguen operativos.

## Verificación y encendido

El cambio llega apagado. Revisar el borrador y aplicarlo a un entorno de prueba antes de cambiar producción:

1. Confirmar que el entorno de prueba no usa datos reales ni credenciales de proveedores de producción. Aplicar la migración de acceso web gratuito. Verificar en ese entorno el regreso mediante enlace de correo o Google con cuentas de prueba, los permisos y la capacidad de abrir IA con una prueba expirada.
2. Ejecutar la compilación y pruebas automatizadas. Probar una cuenta gratuita con 20 usos admitidos y el 21.º rechazado, rutas de ciudadanía/asilo/residencia, idiomas, navegación con cuota agotada y registro de acciones del proveedor. Verificar que el estudio, el portal de suscriptores y la conciliación no se vean afectados.
3. Antes de habilitarlo en producción, verificar el número de suscripciones web activas y sesiones de pago abiertas, sin copiar datos identificatorios. Resolver con el propietario qué debe pasar con ellas; una sesión de Stripe abierta antes del cambio puede seguir siendo pagable fuera del sitio. Revisar también el tope del proveedor de IA: una cuota de acciones no es un límite exacto en dólares.
4. Solo cuando pase la revisión, desplegar código y migración al sitio canónico. Confirmar que no se ha activado todavía. Habilitar el modo y los límites en el servidor canónico, comprobar política pública, rutas y límites en español e inglés, nuevos checkouts cerrados y cuentas de pago intactas. Revisar que los cambios del PR de controles web y este cambio no se pisen al integrar.
5. Si se detecta un problema, apagar el modo con la configuración del servidor. Esto restaura la política de prueba original sin modificar su fecha registrada ni los pagos. No volver a abrir compras sin revisar el efecto en usuarios y el anuncio público.
