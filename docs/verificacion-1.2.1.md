# Verificación de Finanzas 1.2.1

Código compilado: `958b8ee5b35c8822e73b4e149dda23e488167e8c`. [Ejecución completa de CI](https://github.com/martiinbz/finanzas-iphone/actions/runs/41483226368), 2 de noviembre de 2026: compilación de simulador y Release para iPhone aprobadas con Xcode 16.4.

## Evidencia comprobada

- 41 pruebas de lógica y persistencia, sin fallos, incluidas conversión numérica exacta y rechazo de importes con más de dos decimales.
- Nueve pruebas de interfaz en simulador iPhone 14, sin fallos. Incluyen las siete pruebas anteriores, una inspección del catálogo de Atajos y una ejecución de la acción real con parámetros completos.
- La ejecución con parámetros completos guarda 12,50 € en la categoría elegida por UUID aunque haya dos categorías con el mismo nombre y el nombre recibido esté desactualizado. Una cuenta inexistente se rechaza sin añadir otro movimiento.
- Los metadatos extraídos de la propia IPA conservan `AddFinanceMovementIntent` y «Registrar movimiento». Publican importe Double con control de campo numérico, categoría como entidad dinámica, concepto de texto y fecha de día sin hora, en ese orden. El script `scripts/verify_shortcut_metadata.py` pasa contra la IPA descargada; fallaba contra la versión anterior.
- Revisión independiente de especificación y código completada. La acción comprueba la sesión antes de escribir y después de cada pregunta, incluyendo cierre y reapertura con el mismo usuario.

## IPA entregada

`Finanzas-1.2.1.ipa`, versión 1.2.1, compilación 4, identificador `com.martiinbz.finanzas.personal`, arm64, iOS mínimo 17.0. Sin firmar, para firmar con SideStore.

- Tamaño: 2.524.363 bytes.
- SHA-256: `695ad7ef0e84a1f62fb00d7e425a653e6f5cf2fee6eb0377396d776889045500`.
- Integridad ZIP comprobada, manifiesto de privacidad presente y sin paquete XCTest ni controles/datos de prueba o diagnósticos DEBUG en el ejecutable Release.

## Límites de la comprobación

La inspección de Atajos muestra la acción en su catálogo, pero no demostró las cuatro preguntas nativas completas. La prueba con parámetros completos verifica el guardado, no el teclado ni el calendario del sistema. Falta comprobar en el iPhone del usuario la presentación y el orden de las cuatro preguntas, el día de hoy preseleccionado y el doble toque con esta actualización. El código prepara la fecha al ejecutar la pregunta, en lugar de fijarla al compilar o instalar.

Instala sobre la aplicación actual y ábrela una vez. Conserva **Registrar movimiento**. Si el atajo antiguo conserva valores o variables «Preguntar cada vez» de los parámetros anteriores, elimina esos valores de los cuatro campos; si iOS mantiene el esquema antiguo, vuelve a añadir la misma acción **Registrar movimiento** dentro del atajo. Mantén cuenta y tipo configurados. No necesitas sustituirla por «Abrir nuevo gasto».

Esta actualización no cambia el esquema ni los controles de acceso de Supabase. No se han utilizado datos financieros reales en las pruebas.
