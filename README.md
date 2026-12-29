# La Divisa — security hardening

Esta rama contiene una primera intervención técnica. No modifica la rama de producción.

## Cambios incluidos
- TLS verificado y destinos/redirecciones limitados para el lector del BCV.
- Validación numérica compartida y pruebas automatizadas.
- Timeouts, validación HTTP y control de datos para Binance P2P y CoinGecko.
- Proxy propio para tasas internacionales con caché del servidor.
- Cabeceras HTTP de seguridad y CSP transitoria.
- Service Worker restringido a recursos propios y con limpieza de caché bajo prefijo de la aplicación.
- Frontend conectado al proxy de tasas globales y con mejor conservación de fuente/fecha.

## Pruebas
Requiere Node.js 20 o posterior y no necesita dependencias externas:

\`\`\`bash
npm test
\`\`\`

## Limitaciones conocidas
- Los endpoints son públicos y de solo lectura. CORS abierto permite consumo desde navegadores de terceros; no equivale a autenticación ni evita tráfico de bots.
- Vercel Hobby tiene limitaciones de firewall y de retención de registros. No se simula un rate limiter distribuido usando memoria de una función.
- La CSP conserva \`'unsafe-inline'\` para no romper el HTML monolítico actual. Para endurecerla más, el siguiente paso es extraer CSS/JS a archivos y eliminar inline o utilizar hashes/nonce.
- El icono original se conserva para no alterar la marca. Su optimización queda pendiente de revisar resolución, transparencias y apariencia.
- Las pruebas unitarias cubren validación y cálculo; cada proveedor debe probarse también en la URL Preview y compararse con su fuente.

## Criterios de publicación
No fusionar a \`main\` hasta probar las tasas BCV, Binance, CoinGecko y divisas globales, además de instalación PWA, modo offline y navegación móvil.
