# Finanzas personales para iPhone

Diseño de la primera versión · 30 de octubre de 2026

## Objetivo y decisiones confirmadas

App de uso personal para un iPhone 14, sin publicación en la App Store. El usuario trabaja con Windows y acepta introducir sus cuentas y saldos manualmente. La maqueta minimalista presentada en el chat está aprobada: tonos verdes suaves, cuatro secciones y botón central «+». Este botón permite registrar tanto ingresos como gastos.

La maqueta es una demostración con datos ficticios. La app real comenzará vacía y conservará los datos entre aperturas.

## Enfoque propuesto

Se propone una app nativa con SwiftUI, almacenamiento local y una integración con Atajos. Encaja con el uso exclusivo en iPhone y permite trabajar las acciones del sistema junto con la interfaz.

Se han considerado dos alternativas: una app web simplificaría la distribución, pero exigiría otro planteamiento para la integración con Atajos y el almacenamiento; una app multiplataforma añadiría una capa técnica que no aporta una ventaja inmediata para este uso personal en iPhone.

El código se preparará desde Windows. La compilación para dispositivo necesitará un entorno macOS con Xcode, inicialmente mediante un flujo de compilación en la nube. Se preparará un IPA destinado a su posterior firma e instalación con SideStore. La disponibilidad del servicio, sus cuotas y la instalación efectiva deben verificarse antes de declarar la app lista. LiveContainer queda como alternativa, sujeta a comprobar las integraciones necesarias.

## Pantallas y acciones

### Inicio

Patrimonio total de todas las cuentas, incluidas las archivadas: archivar solo oculta la cuenta de la operativa habitual y no significa que ese dinero deje de existir. Si hay cuentas archivadas se indica junto al total. Variación del periodo seleccionado, evolución histórica, ingresos y gastos del mes y últimos movimientos. Selector de periodos: un mes, seis meses y un año. Si falta historia, se muestran únicamente las fechas disponibles; nunca se inventan datos anteriores.

### Cuentas

Crear y editar cuentas de banco, efectivo e inversión, con nombre, saldo inicial y fecha. Ver saldo e historial de cada cuenta. Archivar una cuenta conserva sus movimientos; no se permite eliminar una cuenta con movimientos asociados sin resolverlos primero.

En una cuenta de inversión se registra su valor total manualmente, sin necesidad de introducir cada activo. Las nuevas valoraciones conservan fecha e historial y se distinguen de ingresos, gastos y transferencias.

### Movimientos y botón «+»

El botón «+» abre un formulario con selector Gasto / Ingreso. Campos: importe positivo, concepto, categoría, cuenta y fecha; nota opcional. El tipo determina si se suma o resta el importe. El gasto es la opción inicial para agilizar el registro cotidiano.

Categorías iniciales de gasto: Alimentación, Restaurantes, Transporte, Ocio, Hogar y Otros. Categorías iniciales de ingreso: Nómina, Trabajo extra, Dividendos, Regalos y Otros ingresos. Se podrán añadir y renombrar categorías; una categoría utilizada no se elimina sin reasignar sus movimientos.

La lista permite consultar, editar y eliminar movimientos, con confirmación al eliminar. Editar o eliminar recalcula el saldo y los resúmenes correspondientes. Se permite registrar movimientos de fechas pasadas y filtrar por mes, cuenta y categoría.

Las transferencias entre cuentas propias se crean desde la sección Cuentas, indicando origen, destino, importe y fecha. No cuentan como ingreso ni gasto y no cambian el patrimonio total. Ambos lados se guardan en una sola operación para evitar transferencias incompletas.

### Resumen mensual

Ingresos, gastos, balance del mes, reparto de gastos por categorías y comparación con el mes anterior. El reparto por categorías solo incluye gastos. Los meses vacíos muestran un estado sin movimientos, sin porcentajes inválidos ni gráficos ficticios.

## Cálculos e historial

- Primera versión en euros. Importes almacenados en céntimos enteros para evitar errores de redondeo.
- Saldo de una cuenta: saldo inicial más ingresos, menos gastos, más transferencias recibidas y menos transferencias enviadas, teniendo en cuenta sus ajustes de valoración.
- Patrimonio: suma de los saldos de las cuentas en la fecha consultada. Los saldos negativos restan al total.
- Una valoración manual fija el saldo de la cuenta en esa fecha mediante un ajuste explícito. El ajuste se muestra en el historial y no se cuenta como ingreso ni gasto.
- Las valoraciones de inversión distinguen la variación de valor de las aportaciones y retiradas registradas como transferencias.
- La evolución se calcula por fecha a partir de saldos iniciales, movimientos y valoraciones. Los días sin cambios conservan el último saldo conocido. Editar un movimiento pasado recalcula la historia posterior.
- El balance mensual es ingresos menos gastos. No representa por sí mismo la variación del patrimonio, que también puede incluir cambios de valoración.
- Se conserva la zona horaria del libro al crearlo para interpretar las fechas de operación y sus valoraciones de forma estable durante viajes o cambios de zona del dispositivo. Las copias conservan esa zona. Los informes pueden consultar un calendario explícito sin cambiar las invariantes de los registros guardados.
- No se permiten importes vacíos, cero ni negativos en ingresos, gastos o transferencias; los saldos iniciales y valoraciones pueden ser cero o negativos. No se permiten movimientos anteriores al inicio de la cuenta.

## Datos y privacidad

Datos en el dispositivo, sin cuenta de usuario, publicidad, analítica ni credenciales bancarias. Cuentas, categorías, movimientos, transferencias y valoraciones tendrán identificadores estables.

Una capa de almacenamiento local conservará los registros; una capa de cálculo producirá saldos, series y resúmenes; la interfaz y las acciones de Atajos utilizarán esas mismas operaciones para evitar reglas distintas.

Se incluye exportación e importación de una copia completa en JSON, con versión de formato y validación. La restauración reemplaza los datos únicamente tras confirmación y se realiza de forma atómica. Se ofrece exportación CSV de movimientos para consultarlos fuera de la app. Estas copias se gestionan con el selector y la hoja de compartir de iOS.

## Registro rápido e integración con iOS

La primera versión incluye una acción de Atajos para registrar movimientos con importe, tipo, cuenta, categoría y concepto. El usuario asignará un atajo al doble toque trasero desde los ajustes de accesibilidad. El atajo pedirá los campos que falten; el gesto no deduce el importe de una compra.

El registro automático de pagos con Apple Pay se tratará como una integración experimental separada. Se verificará qué datos entrega la automatización de Wallet en el iPhone del usuario y cómo ejecuta la acción de la app. No se promete acceso general al historial de Wallet ni sincronización bancaria. Los registros automáticos deberán evitar duplicados cuando el evento aporte un identificador estable; de lo contrario se requerirá una revisión antes de importar posibles coincidencias.

## Validación y entrega

Comprobar ingresos, gastos, transferencias, edición, eliminación, valoraciones, saldos negativos, fechas pasadas y cambios de mes. Verificar que un ingreso aumenta el patrimonio y no se incorpora al gráfico de gastos, y que las transferencias conservan el total.

Comprobar persistencia tras cerrar la app, exportación y restauración de una copia, texto grande, modo oscuro, navegación y formulario en el tamaño del iPhone 14. Validar las acciones de Atajos y la instalación real con SideStore en el dispositivo.

Entrega prevista: proyecto fuente, comprobaciones de cálculo, flujo de compilación y guía de instalación y copias de seguridad. Solo se entregará un IPA como compilado y verificado cuando exista una compilación real satisfactoria; el código preparado o la maqueta no sustituyen esa comprobación.

Fuera de esta primera versión: sincronización bancaria, cotizaciones en tiempo real, multimoneda, suscripciones, presupuestos, gastos recurrentes y sincronización entre dispositivos.
