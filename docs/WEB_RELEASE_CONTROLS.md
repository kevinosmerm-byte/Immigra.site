# Checklist web de IMMIGRA.site

Se aplica al sitio canónico y a cada versión web. No hace falta duplicar páginas o servicios. Un control existente en el código **no** confirma que todas sus integraciones funcionen en producción.

| N.º | Control | Cómo se cubre y qué se verifica |
| --- | --- | --- |
| 1 | Privacidad | /privacidad y /privacy describen cuenta, voz, IA, almacenamiento y borrado. Contrastar la política con los proveedores y plazos de retención efectivamente configurados antes de cambiar afirmaciones o recopilar datos nuevos. |
| 2 | Términos | /terminos y /terms describen el alcance educativo, prueba, renovación y cancelación. Cotejar textos del sitio con los planes mostrados y el checkout. |
| 3 | API y secretos | Conservar operaciones con credenciales en el servidor. Revisar las variables requeridas por nombre, sin copiar valores a reportes, archivos públicos, registros de pruebas ni al navegador. |
| 4 | HTTPS | Confirmar que HTTP redirige a HTTPS en el dominio real y que los recursos no dan advertencias de contenido mixto; no asumir lo mismo de un preview local. |
| 5 | Cookies y preferencias | Conservar el consentimiento previo de medición en guías públicas y su opción de rechazo/cambio. Verificar que rechazar no interrumpe la práctica. No instalar etiquetas en cuentas ni entrevistas. |
| 6 | Metadescripciones | Verificación de publicación comprueba que las páginas públicas generadas tengan descripciones distintas, idioma y URL canónica. |
| 7 | Vista previa social | Se actualiza la imagen pública para compartir el mismo diseño con menos peso. Verificar título, descripción e imagen real compartida; un cliente puede seguir mostrando una versión en caché. |
| 8 | Favicon | Se conserva la marca actual; el archivo se verifica como parte del paquete público. |
| 9 | Sitemap y robots | Se conservan los archivos generados. La página de error 404 nunca se indexa ni se incluye en sitemap. Los permisos de cuenta siguen siendo responsabilidad de la aplicación. |
| 10 | Texto alternativo | Mantener ALT vacío en decoración con etiqueta adyacente y conservar alternativas significativas en contenido. Cuando una imagen de práctica sea parte del ejercicio, revisar que el ALT sirva de pista sin regalar la respuesta. |
| 11 | Imágenes | El fondo web, las tres tarjetas de la portada y la vista previa social pasan a versiones más ligeras. Se conservan originales usados por clientes antiguos o por el paquete nativo. Los archivos públicos optimizados tienen un límite de tamaño en pruebas. |
| 12 | Velocidad | Ya hay compresión HTTP y caché para activos con huella. Medir en móvil real y una conexión limitada, antes y después, sin confundir ahorro en bytes con mejora en tiempos medidos. |
| 13 | Contraste | Se oscurecen los fondos del botón principal y las acciones de estudio; los cuatro controles se prueban con contraste mínimo de 4.5:1 para su texto blanco. La página 404 también usa colores de alto contraste y foco visible. No equivale a una auditoría WCAG completa. |
| 14 | Móvil | Validar a 320 y 390 píxeles, en español e inglés: CTA lleva al selector visible, tarjetas funcionan, y los textos no quedan cubiertos. Verificación adicional de teclado, voz y pago en iOS y Android físicos queda separada. |
| 15 | Página 404 | Disponible para navegación pública, con estado 404 real, enlaces de regreso y sin insertar la URL fallida en HTML. Respuestas de API y archivos no se cambian por una página HTML. |
| 16 | Enlaces rotos | Ejecutar las pruebas que comprueban las rutas públicas internas y `scripts/check-live.py` tras publicar; revisar enlaces externos según su destino. Probar ambos planes con Stripe de prueba, sin cobros reales. |
| 17 | Formularios | Conservar validación del servidor; probar registros vacíos/incorrectos y recuperación de errores solo con datos sintéticos y en un entorno autorizado. No confundir reglas del formulario con tolerancia de práctica de escritura. |
| 18 | Antispam | Conservar los límites ya presentes en registro y API. Comprobar comportamiento en pruebas controladas, sin generarle tráfico repetitivo a producción. |
| 19 | GA4 | No habilitado por este cambio. Ads y GA4 son distintos. Cualquier integración futura debe tener propiedad confirmada, consentimiento y eventos genéricos sin rutas sensibles, documentos, identificadores de casos ni respuestas. |
| 20 | CTA | El botón principal de la web pasa a «Comienza a estudiar gratis» e informa la misma acción en inglés. Conserva el foco y destino del selector de módulos. |

## Antes de integrar

`npm run build` comprueba pruebas de aplicación, compilación y paquete de publicación. Ejecutar también el flujo de invitado en una vista móvil y la comprobación HTTP del servidor unificado. La salud de Stripe, autenticación por correo, dispositivos físicos, configuración de producción, retención real y medición GA4 requieren verificaciones separadas; no marcar como comprobadas solo por pasar la compilación.
