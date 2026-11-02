# Verificación de Finanzas 1.2.0 (build 3)

Resultado del 2 de noviembre de 2026: **46 pruebas automáticas aprobadas, sin fallos**, compilación de simulador y compilación Release para iPhone correctas.

- Fuente compilada: `2738b0a839df2f9e4553f42c78ceae8fa8d45f3d`.
- [Ejecución completa 41435684065](https://github.com/martiinbz/finanzas-iphone/actions/runs/41435684065): todos los pasos requeridos correctos, incluido empaquetado y subida del IPA.
- Xcode 16.4, Swift 6.1.2; simulador **iPhone 14 con iOS 18.5**, pantalla 390 × 844 puntos.
- Los commits posteriores de documentación no cambian el código compilado.

## Cálculos, datos y compatibilidad: 39 pruebas

Incluyen las 32 pruebas anteriores y siete nuevas para iconos/presupuestos: categorías antiguas sin icono, lectura del libro versión 1 sin presupuestos, conservación de UUID, serialización de iconos y reglas en LedgerDocument, límites recurrentes entre años, cambio desde un mes sin alterar el pasado, retirada del límite, porcentaje superior al 100 %, exclusión de otros tipos de movimiento, ausencia de arrastre, fechas/zona horaria, duplicados, referencias inválidas y mutaciones atómicas.

Las pruebas existentes de caché y sincronización siguen cubriendo aislamiento entre usuarios, cambios offline, revisiones, reintento idempotente, conflictos y conservación de archivos dañados. El esquema y los permisos de Supabase son los de 1.1; los campos nuevos se incluyen en el mismo libro privado.

## Interfaz: siete pruebas

1. Acceso, creación de cuenta, gasto, ingreso, patrimonio y resumen mensual en español.
2. Cierre de sesión y aislamiento del libro entre dos usuarios de prueba.
3. Registro rápido: importe inválido conserva los campos, corregirlo retira el error, desplegable de categorías de gasto, fecha de hoy, registro en la categoría elegida y nuevo formulario limpio.
4. Presupuesto de 10 € con gasto de 15 €: 150 %, exceso de 5 €, acceso al desglose y retirada del límite.
5. Selección de icono y conservación al reabrir el editor.
6. Nueve movimientos: último movimiento completo sobre el menú en Inicio y en el listado completo, y apertura para editarlo.
7. Solicitud real de URL con otro formulario abierto: aviso pendiente, borrador intacto, Cancelar abre el gasto rápido y repetir la URL conserva el nuevo borrador. Esta prueba pasó en 23,072 segundos.

Las capturas exportadas de la ejecución final se han revisado: resumen con barras visibles antes de las comparaciones, teclado decimal sin error antiguo, último movimiento sobre el menú y aviso pendiente dentro del formulario, sin tapar Guardar/Cancelar. Los datos son ejemplos de las pruebas, no datos del usuario.

El botón auxiliar de solicitud de URL solo existe en Debug y con ambas variables de prueba activadas; utiliza el manejador real de la app. La comprobación del binario Release confirma que los identificadores y variables de esa prueba no están incluidos.

## IPA entregado

`Finanzas-1.2.0.ipa`, sin firmar para instalar con SideStore:

- 2.501.684 bytes; ZIP íntegro.
- Bundle ID `com.martiinbz.finanzas.personal`; versión `1.2.0`; build `3`; mínimo iOS `17.0`; ejecutable arm64.
- SHA-256: `bdcefad5bb62e0a83ef980959b763ab7bfecd4f91040037f2da30f817e126030`.
- Sin bundle XCTest ni cadenas `FINANZAS_UI_TESTING`, `FINANZAS_UI_TEST_ROUTE`, `externalQuickRequest` o correo de fixture en el ejecutable.

## Alcance de la comprobación

El usuario ha confirmado que la versión anterior está instalada y que el doble toque funciona. La instalación física de 1.2, la firma de SideStore y la ejecución del atajo actualizado se comprueban en su iPhone. Los siete tests de interfaz usan usuarios simulados; no sustituyen una prueba de correo real, restauración tras desinstalar o Wallet. Las revisiones independientes de especificación y calidad del código terminaron sin incidencias confirmadas pendientes.

Las pruebas de regresión detectaron primero las funciones ausentes (41427934556 y 41428674631), el error que persistía tras corregir el importe (41431141704), el aviso sobre la barra superior (41432329959) y la entrega pendiente tras cancelar (41433769401). La ejecución final indicada arriba valida sus correcciones.
