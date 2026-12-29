# La Divisa — endurecimiento y verificación

Esta rama contiene la segunda fase de mejoras sobre el `main` ya actualizado. Se conserva como propuesta separada y no modifica producción.

## Cambios
- Lector del BCV con TLS verificado, dominios permitidos, redirecciones validadas, timeout, límite de respuesta y parser por bloques oficiales.
- Respaldo DolarAPI rotulado por separado; la aplicación no lo presenta como una lectura directa del BCV.
- Binance P2P con muestras mínimas, mediana correcta, cantidades de anuncios y método de cálculo explicado.
- Proxy de tasas internacionales y validación de respuestas.
- Tiempos de consulta separados de las fechas que informa cada proveedor.
- Datos locales validados antes de mostrarse y marcados como anteriores cuando no se actualizan.
- Alertas BCV restringidas a publicaciones identificadas como oficiales del BCV.
- HTML, JavaScript y CSS separados; renderizado con APIs seguras del DOM.
- CSP sin scripts ni atributos de estilo inline; cabeceras HTTP de seguridad.
- Caché PWA limitada a activos de la aplicación, con icono vectorial y sitemap/robots.
- Pruebas unitarias, regresiones de seguridad/PWA y comprobaciones de sintaxis en GitHub Actions.

## Comprobaciones realizadas
- GitHub Actions ejecutó pruebas de mercado, parser BCV, métodos de API, CSP, PWA y sintaxis.
- La preview de Vercel sirvió la página, activos y cuatro endpoints con HTTP 200.
- La lectura directa del BCV falló inicialmente por validación de cadena TLS en el entorno Node de Vercel. Se mantiene la verificación de certificados; no se desactiva TLS para forzar la lectura.
- Se probó `NODE_USE_SYSTEM_CA=1` únicamente en previews. No resolvió la cadena de certificado del host oficial; no se desactiva TLS y la API conserva el respaldo identificado. Production no tiene esa variable configurada.

## Límites pendientes de infraestructura
- Las API son de solo lectura y ya no publican CORS wildcard; siguen siendo endpoints públicos. La eliminación de CORS no es autenticación ni protección contra bots.
- Está activa en Vercel una regla WAF gratuita que deniega métodos distintos de GET/OPTIONS en `/api/`. No se activó rate limiting por IP: Vercel lo factura por solicitudes permitidas (tarifa publicada: USD 0,50 por millón), por lo que requiere decidir antes el límite y aceptar el coste potencial. Un contador en memoria de funciones serverless no sería fiable.
- La CSP ya no admite estilos ni scripts inline; se mantiene acceso a Google Fonts.
- El icono original PNG de 1254 × 1254 se conserva para compatibilidad; la web y el manifiesto también usan un SVG ligero.
- No se han completado pruebas manuales en todos los modelos de teléfono, navegadores, instalación PWA ni escenarios offline reales.

## Publicación
No fusionar hasta validar el endpoint BCV en la preview, la calculadora, el flujo de instalación y el modo offline. La variable `NODE_USE_SYSTEM_CA=1` debe añadirse a Production (solo con aprobación de publicación) si se confirma que resuelve TLS del BCV.
