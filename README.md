# La Divisa — seguridad, PWA y continuidad sin conexión

La Divisa conserva su identidad visual verde petróleo y dorado, su calculadora, sus referencias de cambio, los proveedores existentes, sus resúmenes compartibles y las funciones de notificación. Esta rama añade una mejora acotada de la lectura oficial del BCV y refuerza la instalación y el uso como aplicación web progresiva (PWA).

## Mejoras en esta rama

### Lectura del BCV con TLS verificado
- El host oficial se consulta con validación TLS normal y estricta; no se desactiva `rejectUnauthorized`.
- Se incorpora el certificado intermedio público **Sectigo Public Server Authentication CA OV R36**, con su huella SHA-256 fijada en el código.
- En cada inicialización se comprueban la huella, la condición de CA y el nombre del certificado antes de utilizarlo.
- La CA adicional se aplica solo al agente HTTPS usado por la función BCV, que además limita destino y redirecciones a `www.bcv.org.ve` y `bcv.org.ve`.
- Se conserva DolarAPI como respaldo rotulado. No se presenta un dato de respaldo como publicación directa del BCV.
- Si el certificado fijado no pasa las comprobaciones o la conexión no puede verificarse, la función falla de forma segura y utiliza el respaldo.

### Instalación y apariencia PWA
- Se mantienen el SVG original y la paleta de La Divisa.
- Se agregan iconos PNG optimizados de 192 × 192 y 512 × 512 para los criterios habituales de instalación en Chromium, además del icono Apple Touch de 180 × 180.
- El PNG grande original sigue disponible para Open Graph/Twitter y compatibilidad, pero no se precarga en el manifiesto de instalación ni en la caché de aplicación.
- Las instrucciones para Safari explican el paso de agregar a la pantalla de inicio y activar la apertura como app web cuando aparezca esa opción.

### Modo sin conexión
- Service Worker v7 precarga el núcleo requerido de la aplicación y trata los iconos secundarios como recursos opcionales, para que un icono ausente no invalide toda la instalación.
- Las navegaciones sin red recuperan la página principal cacheada y, si no existe, muestran una pantalla de respaldo con el diseño y los colores de La Divisa.
- Las respuestas de `/api/` continúan excluidas de la caché estática.
- La calculadora reutiliza las tasas guardadas en el almacenamiento local, marca los datos como anteriores, informa de la falta de conexión y vuelve a consultar los proveedores al recuperar Internet.
- El Service Worker se registra con `updateViaCache: 'none'` y solicita una comprobación de versión para facilitar la recepción de actualizaciones.

## Seguridad y límites
- No se desactiva TLS ni se instalan certificados globalmente en Node.
- La CA fijada solo se usa para las conexiones a los hosts oficiales autorizados del BCV.
- Las API siguen siendo endpoints públicos de solo lectura. La regla WAF existente rechaza métodos distintos de GET/OPTIONS.
- No se habilita rate limiting de pago ni se crean variables de entorno con costes.
- Una PWA sin conexión puede mostrar valores guardados, pero no consultar tasas nuevas hasta recuperar Internet.

## Verificación pendiente en esta rama
- Ejecutar las pruebas de certificado, parser BCV, API, manifest, Service Worker, offline fallback y sintaxis mediante GitHub Actions.
- Desplegar una preview y comprobar si el BCV devuelve ahora `source: "BCV (Oficial)"`; si la cadena no valida, conservar el respaldo.
- Comprobar que los recursos PNG y la pantalla offline responden correctamente desde Vercel.
- Probar instalación y apertura independiente en Android/Chrome y iPhone/Safari. Una emulación de escritorio no sustituye esas pruebas en hardware real.
- Probar el modo sin conexión y el regreso de la conectividad desde un navegador con Service Worker habilitado.

## Publicación
Esta rama no modifica `main` ni producción. Fusionar solo después de que CI y las verificaciones de preview confirmen que la lectura TLS del BCV, la calculadora, la instalación y el modo offline continúan funcionando.
