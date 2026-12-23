# Finanzas web

App instalable para iPhone. Utiliza la misma cuenta y el mismo libro de Supabase que Finanzas 1.3. El formato JSON, los UUID, la zona horaria, el control de revisiones y las reglas de acceso son compatibles con la app nativa.

## Uso

1. En Safari, abre la dirección de producción y elige Compartir → Añadir a pantalla de inicio → Abrir como app web.
2. Abre el icono e inicia sesión con tu correo y contraseña de Finanzas. Se descargará el último libro sincronizado.
3. Para el doble toque, abre Ajustes → Doble toque con Atajos. Selecciona una cuenta, genera una clave y sigue la guía de configuración de Atajos.

El atajo solicita importe, categoría, concepto y fecha mediante acciones nativas de iOS. Consulta las categorías y registra el gasto en el mismo libro mediante HTTPS. Necesita conexión y una clave revocable que se genera desde la web. Los cambios que hagas en la web sin conexión se guardan en el dispositivo y se envían al volver con conexión.

## Desarrollo

Desde la raíz del repositorio ejecuta `npm ci --prefix web`, `npm test --prefix web` y `npm run build --prefix web`. El ensayo de navegador usa datos ficticios. Ejecuta `npm run preview --prefix web` y, desde `web/`, `node e2e/smoke.mjs` con Chromium de Playwright instalado.

Vercel construye desde la raíz con `vercel.json`. El proyecto utiliza la URL y la clave publicable del proyecto Supabase de Finanzas. Para apuntar a otro proyecto utiliza `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`. Las rutas de correo admitidas en Supabase son `/auth/callback` y `/auth/recovery` bajo el dominio de producción, además de las de la app nativa.

La ruta `/api/atajo` utiliza la migración `202611300001_web_expense_shortcuts.sql`. La clave está limitada a las categorías de gasto y a añadir movimientos en la cuenta elegida. La base de datos guarda su hash.

## Inversiones

Desde Inversiones, importa una vez la copia XLSX del modelo original antes de añadir activos manualmente. El navegador lee la primera hoja (A2:C7, B10, B11 y M:O desde la fila 2). Revisa el resumen antes de confirmar. El original permanece intacto. Los importes se guardan en céntimos en ledger.investments y se sincronizan con el libro privado. Mantén una copia por separado si usas también clientes antiguos que podrían omitir campos nuevos al guardar.

El resultado global compara la última valoración con las aportaciones netas acumuladas. No es una TIR. Los periodos filtran el gráfico desde la última fecha disponible. Para ver resultados individuales introduce el coste de las posiciones abiertas. Guarda el histórico con Registrar valoración. Inicio incluye la cartera en el total y excluye las inversiones de la curva. La cartera sustituye el saldo de la primera cuenta de inversión activa. Si hay varias, elige la vinculada en Cuentas. Si no hay ninguna, aparece una cuenta virtual. El saldo bancario sigue reflejando las transferencias.

Para el plan, los objetivos deben sumar 100. Se reparte el presupuesto en proporción a los déficits positivos tras añadirlo a la cartera. Los restos del redondeo se asignan por mayor fracción. La reserva queda fuera de lo invertido. Al activar la reserva mensual, la propuesta se anota una vez en cada mes en que se abre Inversiones con cotizaciones disponibles. No se reconstruyen meses omitidos. La marca Solo unidades enteras se puede editar porque la fraccionabilidad depende del bróker.

### Sincronización opcional con Google

1. Activa Google Sheets API en un proyecto de Google Cloud. Configura la pantalla de consentimiento y, en pruebas, añade la cuenta de Google como usuario de prueba.
2. Crea un cliente OAuth de aplicación web y registra el origen HTTPS exacto de la aplicación en Orígenes de JavaScript autorizados.
3. Introduce el ID público en Inversiones → Google Sheets, o configura VITE_GOOGLE_CLIENT_ID en Vercel antes de compilar para usarlo en todos los dispositivos. No añadas un secreto de cliente al navegador.
4. En Inversiones abre Google Sheets y autoriza la creación de una hoja nueva. Se solicita drive.file. El token de acceso solo se conserva en memoria durante la sesión de la pestaña. Reconecta al volver o al caducar. La sincronización consulta la hoja cada minuto con la pestaña activa y también tras cambios locales.

Usa Activos (A:J), Historial (A:C) y Plan (A2). Escribe valores, sin fórmulas, en esas columnas administradas. Los objetivos se escriben como números del 0 al 100. Conserva los encabezados y los identificadores. Añade filas de activos con ID vacío para generar uno. Usa una fecha por día en el histórico. Crea pestañas adicionales para análisis propios. Si hay cambios en ambas copias, la sincronización se detiene. Guarda una copia de ambas y concilia los valores manualmente antes de reconectar. Evita editar simultáneamente durante una escritura.


### Cotizaciones

La ruta /api/cotizacion?code= consulta el histórico diario de Yahoo Finance en euros. Es una fuente no oficial con disponibilidad y retraso variables. Puede haber diferencias respecto al valor liquidativo de la entidad. La petición solo incluye el ISIN o símbolo. Comprueba el nombre del instrumento, el símbolo y la fecha de la ficha. Si hay varias clases, usa el símbolo alternativo en euros que corresponda. Para Bitcoin puedes usar BTC. En el desarrollo local hace falta ejecutar las funciones de Vercel además de Vite.

Con unidades indicadas, la vista calcula el valor según el último precio disponible al abrir la app, al volver a primer plano (intervalo mínimo de un minuto) y cada cinco minutos mientras esté visible. En caso de fallo se conserva el último valor manual. Registrar valoración confirma la foto diaria y el capital aportado. Solo los registros guardados se vuelcan al histórico de Sheets. No hay órdenes automáticas ni conexión a un bróker.

En los periodos acotados se compara el precio de cierre con el último cierre disponible al inicio del periodo. 1D compara sesiones, sin datos intradía. El importe de la variación usa las unidades actuales o, si faltan, las estima dividiendo el valor manual por la cotización. Máx en las filas usa el coste personal si existe. En la ficha siempre se ve la serie del instrumento. En periodos sin suficientes registros, una simulación identificada como tal permite ver cómo habrían evolucionado las cantidades actuales cuando todos los activos tienen precios y unidades.


## Órdenes y rendimiento

En Aportaciones se puede anotar una orden pendiente por activo. Al liquidarse, confirma la fecha, unidades y total cobrado (incluidas las comisiones). La fecha no puede preceder a la última valoración. Se registra como capital nuevo. No dupliques el ingreso en las aportaciones manuales. Las órdenes y compras se conservan en el libro privado de la app. Sheets refleja los cambios de unidades, importes, reservas e histórico. No se crean órdenes bursátiles ni cargos bancarios.

La cifra grande siempre muestra el valor actual. Máx compara el saldo con las aportaciones acumuladas. Con valoraciones registradas, el rendimiento del intervalo descuenta flujos netos y pondera el capital por tiempo con Dietz modificado. Si faltan valoraciones y hay cotizaciones y unidades, la simulación compara las mismas posiciones en ambos extremos.

## Valoraciones diarias

La función de Vercel /api/cierre-diario se ejecuta a las 21:00 UTC (22:00 en invierno y 23:00 en verano en Madrid, con el margen de ejecución del plan de Vercel). Requiere aplicar supabase/migrations/202612230001_daily_portfolio.sql tras la migración de avisos y usar el CRON_SECRET ya registrado del resumen mensual. No requiere una clave de administración de Supabase. Tras el primer cierre verifica en Inversiones → Evolución histórica → Valoraciones diarias que indique «Cierre programado».

La app también anota la primera observación diaria al abrirla y recibir precios. El cierre programado tiene prioridad. Las filas reconstruidas usan las unidades del último registro si coinciden con las actuales y los últimos precios disponibles hasta cada fecha. Son estimaciones, pues puede haber habido operaciones intermedias no registradas. El primer registro no reconstruye operaciones previas. Ningún cierre automático reemplaza una valoración manual en la curva o en Sheets. La pestaña Historial recibe una fila por fecha al sincronizar con Google. El detalle por activo se conserva solo en el libro privado. Los precios sin cotización se indican como valores manuales.

En la ficha y en cada fila, compara con el bróker el ISIN, la divisa, la fecha de valoración y el precio unitario. Una cotización diaria puede ser anterior a la fecha de captura.
