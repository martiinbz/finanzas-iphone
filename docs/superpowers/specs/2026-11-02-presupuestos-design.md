# Finanzas 1.2: presupuestos y registro rápido

Diseño aprobado en el chat el 2 de noviembre de 2026, después de revisar la propuesta interactiva. Se continúa en el checkout de trabajo existente `feat/personal-finance`.

## Registro

El doble toque abre el formulario rápido en primer plano: importe positivo con teclado decimal, concepto de texto, categoría elegida entre las categorías de gasto existentes, fecha mediante calendario con hoy seleccionado al abrir. Cuenta activa predeterminada y selector visible para cambiarla. Guardar una sola vez y cerrar; errores mantienen los campos. Sin cuentas se permite crear una. El botón + conserva gasto/ingreso y el editor completo. La acción antigua de registro directo se mantiene compatible; los ajustes explican cómo sustituir el atajo por «Abrir nuevo gasto».

Si otro formulario ya está abierto, se conserva su borrador y se muestra un aviso de gasto rápido pendiente. La solicitud se atiende al cerrar todos los formularios, después de la devolución real de `.sheet(onDismiss:)`. Solicitudes repetidas mientras está abierto un gasto rápido conservan el borrador actual. Cambio de usuario, recuperación de contraseña y conflicto cancelan solicitudes pendientes y cierran la presentación financiera.

## Categorías

Catálogo de símbolos SF Symbols simples, sin emojis, elegido mediante cuadrícula accesible. Campo opcional en el JSON: categorías antiguas usan etiqueta; nuevas categorías predeterminadas reciben iconos representativos. Categorías y movimientos muestran el icono. Los colores de importes significan gasto rojo e ingreso verde; transferencias/valoraciones son neutras.

## Presupuestos

La pestaña Movimientos se convierte en Presupuestos. Lista de todas las categorías de gasto para el mes seleccionado: gastado/límite, porcentaje y barra. Sin límite se muestra «Sin presupuesto», sin porcentaje ficticio. Verde al comenzar, ámbar al acercarse al límite y rojo al alcanzarlo/superarlo. El porcentaje puede superar 100%; la barra se limita al ancho disponible y se indica el exceso en euros.

Cada límite se repite en meses siguientes. Editar crea/reemplaza una regla con vigencia desde el mes seleccionado; no altera meses anteriores. Quitar límite crea una regla sin importe. No hay arrastre entre meses. Solo gastos de esa categoría y mes cuentan; ingresos, transferencias y valoraciones se excluyen. Abrir categoría muestra todos sus gastos del mes y permite editarlos, más editar el límite. Inicio ofrece «Ver todos» para conservar el listado completo y sus filtros.

## Inicio y resumen

Corregir composición del contenedor de pestañas y menú inferior para que el último movimiento sea completamente visible y pulsable en iPhone. Probar mediante desplazamiento con suficientes movimientos.

Resumen conserva selector mensual, ingresos destacados en verde, gastos en rojo y balance (ingresos menos gastos, sin transferencias/valoraciones). Gráfico horizontal por categorías, importes y porcentajes ordenados de mayor a menor, más variaciones respecto al mes anterior. Estados vacíos claros, sin gráficos ficticios.

## Persistencia y compatibilidad

Iconos y reglas de presupuesto viajan en el libro JSON ya privado por usuario, tanto en caché como en Supabase y copias completas. Lectura compatible con documentos 1.0/1.1 sin esos campos; no se borran libros ni sesiones. La base de datos admite campos adicionales del libro sin cambios de permisos. Validar límites positivos, categoría de gasto existente, fechas válidas y una regla por categoría/mes. Desaconsejar volver a versiones antiguas que ignoran esos campos. Mismo bundle ID y esquema URL; versión 1.2.0, build 3.

## Verificación

Pruebas de migración JSON, continuidad de límites, edición sin cambiar meses anteriores, quitar límite, exceso y exclusión de otros tipos, validación y sincronización/copia. Pruebas en simulador de registro rápido, selector de icono, presupuesto y desglose, resumen y acceso al último movimiento sobre el menú. Compilación Release para iPhone y comprobación del IPA sin firmar para SideStore. El doble toque físico y teclado en el iPhone siguen siendo comprobaciones del usuario.
