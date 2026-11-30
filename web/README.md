# Finanzas web

App instalable para iPhone. Utiliza la misma cuenta y el mismo libro de Supabase que Finanzas 1.3. El formato JSON, los UUID, la zona horaria, el control de revisiones y las reglas de acceso son compatibles con la app nativa.

## Uso

1. En Safari, abre la dirección de producción y elige Compartir → Añadir a pantalla de inicio → Abrir como app web.
2. Abre el icono e inicia sesión con tu correo y contraseña de Finanzas. Se descargará el último libro sincronizado.
3. Para el doble toque, copia en Ajustes el enlace de gasto rápido. En Atajos, crea un atajo con la acción Abrir URL y pega el enlace. Selecciónalo en Ajustes → Accesibilidad → Tocar → Tocar atrás → Doble toque.

El atajo abre el formulario web. Safari y la app instalada pueden mantener sesiones separadas. Los cambios sin conexión se guardan en el dispositivo y se envían al volver a abrir la web con conexión.

## Desarrollo

Desde la raíz del repositorio ejecuta `npm ci --prefix web`, `npm test --prefix web` y `npm run build --prefix web`. El ensayo de navegador usa datos ficticios. Ejecuta `npm run preview --prefix web` y, desde `web/`, `node e2e/smoke.mjs` con Chromium de Playwright instalado.

Vercel construye desde la raíz con `vercel.json`. El proyecto utiliza la URL y la clave publicable del proyecto Supabase de Finanzas. Para apuntar a otro proyecto utiliza `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`. Las rutas de correo admitidas en Supabase son `/auth/callback` y `/auth/recovery` bajo el dominio de producción, además de las de la app nativa.
