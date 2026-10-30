# Verificación de Finanzas

Fecha: 30 de octubre de 2026.

## Motor de cálculos y persistencia

Las 17 pruebas XCTest del paquete FinanceCore han pasado en macOS en la [ejecución final 41037891166](https://github.com/martiinbz/finanzas-iphone/actions/runs/41037891166), sin fallos. La misma ejecución compiló la app completa y pasó la prueba de interfaz.

Cobertura: parseo exacto de importes, ingresos, gastos, transferencias, saldos negativos, valoraciones al cierre, ajustes que excluyen aportaciones, edición retroactiva, cuentas archivadas, límites de mes y zona horaria, referencias inválidas, categorías, restauración, escritura fallida, corrupción, copias demasiado grandes y exportación CSV.

Los defectos de zona horaria, tamaño de copia y grafos inválidos se reprodujeron antes de corregirlos. La primera prueba de valoración diferencial también falló por la ausencia de la función y después pasó con su implementación.

## Compilación e interfaz

Compilación de simulador: correcta. Compilación de dispositivo iPhone: correcta. Prueba de interfaz: 1 prueba, 0 fallos. Todo ello en la ejecución final citada, commit `df4f859be5e1323c5c298ddbc39724db50b35400`, con Xcode 16.4 y SDK iOS 18.5.

La prueba de interfaz crea una cuenta con 1000 €, registra un gasto de 12,50 € y un ingreso de 50 €, comprueba el patrimonio resultante de 1037,50 € y revisa los totales del resumen. También comprueba que el nombre del mes esté en español. Se ejecutó en un simulador iPhone 16 Pro. Las capturas de Inicio y Resumen se revisaron visualmente; no se han alterado para la entrega. La app entregada comienza vacía, sin los datos usados por la prueba.

## IPA entregado

`Finanzas-1.0.0.ipa`: app nativa arm64, identificador `com.martiinbz.finanzas.personal`, versión 1.0.0, mínimo iOS 17.0. Está sin firmar para que SideStore lo firme al instalarlo.

Se ha comprobado localmente la integridad ZIP, el Info.plist, la existencia del ejecutable Mach-O arm64 y su correspondencia con el commit compilado. SHA-256 del archivo entregado:

```text
d33d7f04a57bb30102130b65a4d16af6b1edc994031c6eca1099108fb17b5737
```

## Revisión de código

Revisión independiente del alcance y de calidad completada para el núcleo, la persistencia, las pantallas y Atajos. Se corrigieron los hallazgos que afectaban al alcance o a los datos. Se conserva como mejora futura el rendimiento de grandes historiales y la defensa del API ante transacciones anidadas, que la app no utiliza.

## Comprobaciones que necesitan tu iPhone

- Firma e instalación del IPA con SideStore y apertura de la app.
- Persistencia tras cerrar la app y volver a abrirla en el dispositivo.
- Exportación y restauración mediante Archivos en el teléfono.
- Descubrimiento y ejecución de las acciones de Atajos.
- Doble toque asignado al atajo.
- Renovación de firma antes de la caducidad.
- Automatización experimental de Wallet y comportamiento con tu tarjeta y versión de iOS.
- Apariencia en modo oscuro, texto de accesibilidad y uso habitual en el iPhone 14. El código incluye colores adaptativos y componentes nativos, pero esas combinaciones no formaron parte del recorrido automático.

La compilación y las pruebas de simulador no equivalen a estas comprobaciones. No se han introducido datos financieros reales ni credenciales de Apple en el proyecto.
